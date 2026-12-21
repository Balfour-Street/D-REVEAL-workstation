import { describe, expect, it } from "vitest";
import { buildCongressSnapshot, type PoliticianTrade } from "../src/index.js";

const trade = (
  id: string,
  ticker: string,
  transactionType: string,
  amountMid: number,
  transactionDate: string
): PoliticianTrade => ({
  id,
  ticker,
  transactionType,
  amountMid,
  transactionDate,
  politician: {
    id: "nancy-pelosi",
    fullName: "Nancy Pelosi",
    party: "D",
    chamber: "House",
    state: "CA"
  },
  raw: {}
});

describe("buildCongressSnapshot", () => {
  it("builds politician, ticker, and transaction summaries from D-REVEAL trades", () => {
    const snapshot = buildCongressSnapshot([
      trade("one", "NVDA", "Purchase", 250_000, "2026-10-20"),
      trade("two", "NVDA", "Sale", 100_000, "2026-09-10"),
      trade("three", "AAPL", "Purchase", 50_000, "2026-08-01")
    ]);

    expect(snapshot.meta).toEqual(
      expect.objectContaining({
        disclosureCount: 3,
        politicianCount: 1,
        tickerCount: 2,
        buyCount: 2,
        sellCount: 1,
        disclosedValue: 400_000
      })
    );
    expect(snapshot.profiles[0]).toEqual(
      expect.objectContaining({
        fullName: "Nancy Pelosi",
        tradeCount: 3,
        buyCount: 2,
        sellCount: 1,
        latestTradeDate: "2026-10-20"
      })
    );
    expect(snapshot.profiles[0]?.tickers[0]).toEqual(
      expect.objectContaining({
        ticker: "NVDA",
        tradeCount: 2,
        disclosedValue: 350_000
      })
    );
  });
});
