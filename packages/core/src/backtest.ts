import { calculateDisclosureReactions, day, daysBetween, distinctWindows, summarize } from "./reactions.js";
import { insiderKey, memberKey, side } from "./convergence.js";
import { matchesRole } from "./insider-trades.js";
import type { InsiderTrade, PoliticianTrade, OhlcvCandle, ReactionOutcome } from "./types.js";
export interface StudyOptions {
  horizon: number;
  gap: number;
  costBps: number;
  from: string;
  to: string;
  role: string;
  minValue: number;
  minInsiders: number;
  minMembers: number;
  nonOverlap: boolean;
}
export interface StudyData {
  ticker: string;
  insiders: InsiderTrade[];
  congress: PoliticianTrade[];
  candles: OhlcvCandle[];
}
export const strategies = ["Insider", "Executive", "Cluster", "Congress", "Dual", "Custom"] as const;
export type Strategy = (typeof strategies)[number];
export function compareStrategies(universe: StudyData[], benchmark: OhlcvCandle[], opts: StudyOptions) {
  const totals = new Map<Strategy, ReactionOutcome[]>(strategies.map((k) => [k, []]));
  const audit: { strategy: Strategy; ticker: string; knownOn: string; outcome: ReactionOutcome }[] = [];
  const coverage = universe.map(({ ticker, insiders, congress, candles }) => {
    const purchases = congress.filter(
      (p) => side(p) === "buy" && /^(stock|st|stocks|common stock)$/i.test(p.assetType ?? "")
    );
    const members = purchases.filter((p) => p.reportDate && day(p.reportDate) >= day(p.transactionDate));
    const filings = insiders.filter((i) => day(i.filingDate) >= day(i.transactionDate));
    const events = new Map<Strategy, Set<string>>(strategies.map((k) => [k, new Set()]));
    function add(key: Strategy, date: string) {
      if (date >= opts.from && date <= opts.to) events.get(key)!.add(date);
    }
    for (const p of members) add("Congress", day(p.reportDate!));
    for (const i of filings) {
      const filed = day(i.filingDate);
      add("Insider", filed);
      if (matchesRole(i, "CEO") || matchesRole(i, "CFO")) add("Executive", filed);
      const cluster = filings.filter(
        (t) => Math.abs(daysBetween(t.transactionDate, i.transactionDate)) <= 2 && day(t.filingDate) <= filed
      );
      if (new Set(cluster.map(insiderKey)).size >= 2) add("Cluster", filed);
      const eligible = members.filter(
        (p) => Math.abs(daysBetween(i.transactionDate, p.transactionDate)) <= opts.gap
      );
      for (const p of eligible) add("Dual", [filed, day(p.reportDate!)].sort()[1]!);
      if (!matchesRole(i, opts.role) || (i.totalValue ?? 0) < opts.minValue) continue;
      // Each qualifying identity contributes only after its own disclosure.
      const insiderDates = new Map<string, string>(),
        memberDates = new Map<string, string>();
      for (const t of filings) {
        if (
          Math.abs(daysBetween(t.transactionDate, i.transactionDate)) > 2 ||
          !matchesRole(t, opts.role) ||
          (t.totalValue ?? 0) < opts.minValue
        )
          continue;
        const k = insiderKey(t),
          d = day(t.filingDate);
        if (!insiderDates.has(k) || insiderDates.get(k)! > d) insiderDates.set(k, d);
      }
      for (const p of eligible) {
        const k = memberKey(p),
          d = day(p.reportDate!);
        if (!memberDates.has(k) || memberDates.get(k)! > d) memberDates.set(k, d);
      }
      const threshold = [...insiderDates.values()].sort()[opts.minInsiders - 1];
      const reported = [...memberDates.values()].sort()[opts.minMembers - 1];
      if (threshold && reported) add("Custom", [threshold, reported, filed].sort()[2]!);
    }
    for (const [strategy, dates] of events) {
      const rows = calculateDisclosureReactions(
        [...dates].sort().map((d) => ({ ticker, id: d, filingDate: d })),
        candles,
        [opts.horizon],
        benchmark,
        opts.to
      );
      const completed = distinctWindows(
        rows.map((r) => r.outcomes[0]!),
        opts.nonOverlap
      );
      totals.get(strategy)!.push(...completed);
      const chosen = new Set(completed);
      for (const row of rows)
        if (chosen.has(row.outcomes[0]!))
          audit.push({ strategy, ticker, knownOn: row.filingDate, outcome: row.outcomes[0]! });
    }
    return {
      ticker,
      first: candles[0]?.date ?? null,
      last: candles.at(-1)?.date ?? null,
      missingReports: purchases.length - members.length,
      excludedAssets: congress.filter((p) => side(p) === "buy").length - purchases.length,
      events: Object.fromEntries([...events].map(([k, v]) => [k, v.size]))
    };
  });
  const fee = opts.costBps / 100;
  return {
    coverage,
    audit,
    rows: [...totals].map(([strategy, results]) => ({
      strategy,
      ...summarize(results.map((o) => o.returnPercent! - fee)),
      excess: summarize(results.flatMap((o) => (o.excessPercent === null ? [] : [o.excessPercent - fee])))
    }))
  };
}
