import { describe, expect, it } from "vitest";
import { buildConvergenceSignals, type InsiderTrade, type PoliticianTrade } from "../src/index.js";

const insider = (ticker: string, value: number): InsiderTrade => ({
  id: `insider-${ticker}`,
  ticker,
  companyName: `${ticker} Corp`,
  country: "US",
  filingDate: "2026-10-20",
  transactionDate: "2026-10-18",
  insiderName: "Ada Director",
  totalValue: value,
  raw: {}
});

const politician = (ticker: string): PoliticianTrade => ({
  id: `politician-${ticker}`,
  ticker,
  transactionDate: "2026-09-15",
  transactionType: "Purchase",
  amountMid: 75_000,
  politician: {
    id: "representative-one",
    fullName: "Representative One",
    party: "D",
    chamber: "House",
    state: "CA"
  },
  raw: {}
});

describe("buildConvergenceSignals", () => {
  it("ranks tickers held by both insiders and politicians first", () => {
    const signals = buildConvergenceSignals(
      [insider("ONLY", 2_000_000), insider("BOTH", 100_000)],
      [politician("BOTH")]
    );

    expect(signals[0]?.ticker).toBe("BOTH");
    expect(signals[0]?.politicianNames).toEqual(["Representative One"]);
    expect(signals[0]?.politicianDetails).toEqual([
      expect.objectContaining({
        fullName: "Representative One",
        party: "D",
        chamber: "House",
        state: "CA",
        tradeCount: 1,
        disclosedValue: 75_000
      })
    ]);
    expect(signals[1]?.ticker).toBe("ONLY");
  });
});
