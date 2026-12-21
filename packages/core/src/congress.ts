import type {
  CongressPoliticianProfile,
  CongressSnapshot,
  CongressTickerActivity,
  PoliticianTrade
} from "./types.js";

import { side, memberKey } from "./convergence.js";

export function buildCongressSnapshot(trades: PoliticianTrade[]): CongressSnapshot {
  const groups = new Map<string, PoliticianTrade[]>();
  for (const trade of trades) {
    const key = memberKey(trade);
    const matches = groups.get(key) ?? [];
    matches.push(trade);
    groups.set(key, matches);
  }

  const profiles: CongressPoliticianProfile[] = [...groups.entries()]
    .map(([id, politicianTrades]) => {
      const sortedTrades = [...politicianTrades].sort((left, right) =>
        right.transactionDate.localeCompare(left.transactionDate)
      );
      const identity = sortedTrades[0]?.politician ?? politicianTrades[0]?.politician;
      const tickerGroups = new Map<string, PoliticianTrade[]>();
      for (const trade of politicianTrades) {
        const ticker = trade.ticker.toUpperCase();
        const tickerTrades = tickerGroups.get(ticker) ?? [];
        tickerTrades.push(trade);
        tickerGroups.set(ticker, tickerTrades);
      }
      const tickers: CongressTickerActivity[] = [...tickerGroups.entries()]
        .map(([ticker, tickerTrades]) => {
          const latest = [...tickerTrades].sort((left, right) =>
            right.transactionDate.localeCompare(left.transactionDate)
          )[0];
          return {
            ticker,
            tradeCount: tickerTrades.length,
            buyCount: tickerTrades.filter((trade) => side(trade) === "buy").length,
            sellCount: tickerTrades.filter((trade) => side(trade) === "sell").length,
            disclosedValue: tickerTrades.reduce((sum, trade) => sum + (trade.amountMid ?? 0), 0),
            latestTradeDate: latest?.transactionDate ?? "",
            latestTransactionType: latest?.transactionType,
            latestGainLossPercent: latest?.gainLossPercent
          };
        })
        .sort(
          (left, right) => right.disclosedValue - left.disclosedValue || right.tradeCount - left.tradeCount
        );

      return {
        id,
        fullName: identity?.fullName ?? "Unknown politician",
        bioguideId: identity?.bioguideId,
        party: identity?.party,
        chamber: identity?.chamber,
        state: identity?.state,
        district: identity?.district,
        photoUrl: identity?.photoUrl,
        tradeCount: politicianTrades.length,
        buyCount: politicianTrades.filter((trade) => side(trade) === "buy").length,
        sellCount: politicianTrades.filter((trade) => side(trade) === "sell").length,
        disclosedValue: politicianTrades.reduce((sum, trade) => sum + (trade.amountMid ?? 0), 0),
        latestTradeDate: sortedTrades[0]?.transactionDate ?? "",
        tickers,
        latestTrades: sortedTrades.slice(0, 12)
      };
    })
    .sort((left, right) => right.disclosedValue - left.disclosedValue || right.tradeCount - left.tradeCount);

  const dates = trades
    .map((trade) => trade.transactionDate)
    .filter(Boolean)
    .sort();
  const uniqueTickers = new Set(trades.map((trade) => trade.ticker.toUpperCase()));
  return {
    profiles,
    meta: {
      disclosureCount: trades.length,
      politicianCount: profiles.length,
      tickerCount: uniqueTickers.size,
      buyCount: trades.filter((trade) => side(trade) === "buy").length,
      sellCount: trades.filter((trade) => side(trade) === "sell").length,
      disclosedValue: trades.reduce((sum, trade) => sum + (trade.amountMid ?? 0), 0),
      dateFrom: dates[0] ?? null,
      dateTo: dates.at(-1) ?? null
    }
  };
}
