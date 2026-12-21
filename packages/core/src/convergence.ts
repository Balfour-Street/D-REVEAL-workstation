import type { ConvergenceSignal, InsiderTrade, PoliticianTrade } from "./types.js";

import { day, daysBetween } from "./reactions.js";
export function side(t: PoliticianTrade) {
  const type = t.transactionType?.trim() ?? "";
  if (/^(s|sale|sell|sold)\b|\b(partial|full) sale\b/i.test(type)) return "sell";
  if (/^(p|purchase|buy|bought)\b/i.test(type)) return "buy";
  return "other";
}
export const memberKey = (p: PoliticianTrade) =>
  p.politician.id !== "unknown-politician" ? p.politician.id : p.politician.fullName.toLowerCase();
export const insiderKey = (i: InsiderTrade) => i.insiderCik || i.insiderName.trim().toLowerCase();
export const proximity = (n: number) =>
  n <= 7
    ? "0–7 days"
    : n <= 14
      ? "8–14 days"
      : n <= 30
        ? "15–30 days"
        : n <= 60
          ? "31–60 days"
          : n <= 90
            ? "61–90 days"
            : "Historical";
export function buildConvergenceSignals(
  insiderTrades: InsiderTrade[],
  politicianTrades: PoliticianTrade[],
  unavailable = new Set<string>()
): ConvergenceSignal[] {
  const politicianByTicker = new Map<string, PoliticianTrade[]>();
  for (const trade of politicianTrades) {
    const ticker = trade.ticker.toUpperCase();
    const matches = politicianByTicker.get(ticker) ?? [];
    matches.push(trade);
    politicianByTicker.set(ticker, matches);
  }

  const insiderByTicker = new Map<string, InsiderTrade[]>();
  for (const trade of insiderTrades) {
    const ticker = trade.ticker.toUpperCase();
    const matches = insiderByTicker.get(ticker) ?? [];
    matches.push(trade);
    insiderByTicker.set(ticker, matches);
  }

  return [...insiderByTicker.entries()]
    .map(([ticker, insiders]) => {
      const history = politicianByTicker.get(ticker) ?? [];
      const politicians = history.filter((p) => side(p) === "buy");
      let closest: ConvergenceSignal["closest"] = null;
      for (const insider of insiders)
        for (const purchase of politicians) {
          const gap = Math.abs(daysBetween(insider.transactionDate, purchase.transactionDate));
          const canDate =
            purchase.reportDate &&
            day(purchase.reportDate) >= day(purchase.transactionDate) &&
            day(insider.filingDate) >= day(insider.transactionDate);
          const knownOn =
            canDate && purchase.reportDate
              ? [day(insider.filingDate), day(purchase.reportDate)].sort()[1]!
              : null;
          if (
            closest &&
            (gap > closest.gap || (gap === closest.gap && (knownOn ?? "") <= (closest.knownOn ?? "")))
          )
            continue;
          closest = {
            insider,
            purchase,
            gap,
            knownOn,
            disclosureGap:
              canDate && purchase.reportDate
                ? Math.abs(daysBetween(insider.filingDate, purchase.reportDate))
                : null,
            laterSale:
              history
                .filter(
                  (p) =>
                    side(p) === "sell" &&
                    memberKey(p) === memberKey(purchase) &&
                    day(p.transactionDate) > day(purchase.transactionDate)
                )
                .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate))[0] ?? null
          };
        }
      const latestInsider = insiders.reduce((latest, trade) =>
        trade.filingDate > latest.filingDate ? trade : latest
      );
      const latestPoliticianTrade = politicians.reduce<string | null>(
        (latest, trade) => (!latest || trade.transactionDate > latest ? trade.transactionDate : latest),
        null
      );
      const politicianDetails = [
        ...politicians
          .reduce((groups, trade) => {
            const key =
              trade.politician.id !== "unknown-politician"
                ? trade.politician.id
                : trade.politician.fullName.toLowerCase();
            const matches = groups.get(key) ?? [];
            matches.push(trade);
            groups.set(key, matches);
            return groups;
          }, new Map<string, PoliticianTrade[]>())
          .entries()
      ]
        .map(([id, trades]) => {
          const latest = [...trades].sort((left, right) =>
            right.transactionDate.localeCompare(left.transactionDate)
          )[0];
          const identity = latest?.politician ?? trades[0]?.politician;
          return {
            id,
            fullName: identity?.fullName ?? "Unknown politician",
            party: identity?.party,
            chamber: identity?.chamber,
            state: identity?.state,
            tradeCount: trades.length,
            disclosedValue: trades.reduce((sum, trade) => sum + (trade.amountMid ?? 0), 0),
            latestTradeDate: latest?.transactionDate ?? "",
            latestTransactionType: latest?.transactionType
          };
        })
        .sort(
          (left, right) => right.disclosedValue - left.disclosedValue || right.tradeCount - left.tradeCount
        );

      return {
        ticker,
        companyName: latestInsider.companyName,
        closest,
        representative: closest?.insider ?? latestInsider,
        coverage: unavailable.has(ticker) ? ("unavailable" as const) : ("available" as const),
        proximity: unavailable.has(ticker)
          ? "Unavailable"
          : closest
            ? proximity(closest.gap)
            : "Insider only",
        insiderCount: new Set(insiders.map(insiderKey)).size,
        memberCount: politicianDetails.length,
        country: latestInsider.country,
        insiderTradeCount: insiders.length,
        politicianTradeCount: politicians.length,
        insiderValue: insiders.reduce((sum, trade) => sum + (trade.totalValue ?? 0), 0),
        politicianValue: politicians.reduce((sum, trade) => sum + (trade.amountMid ?? 0), 0),
        insiderNames: [...new Set(insiders.map((trade) => trade.insiderName))],
        politicianNames: [...new Set(politicians.map((trade) => trade.politician.fullName))],
        politicianDetails,
        parties: [
          ...new Set(
            politicians
              .map((trade) => trade.politician.party)
              .filter((party): party is string => Boolean(party))
          )
        ],
        latestInsiderFiling: latestInsider.filingDate,
        latestPoliticianTrade
      } satisfies ConvergenceSignal;
    })
    .sort((left, right) => {
      const overlapDelta = Number(right.politicianTradeCount > 0) - Number(left.politicianTradeCount > 0);
      if (overlapDelta !== 0) return overlapDelta;
      return (
        (left.closest?.gap ?? Infinity) - (right.closest?.gap ?? Infinity) ||
        right.insiderValue - left.insiderValue
      );
    });
}
