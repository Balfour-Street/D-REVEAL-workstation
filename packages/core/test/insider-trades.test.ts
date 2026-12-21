import { describe, expect, it } from "vitest";
import { consolidateInsiderTrades, onlyOpenMarketPurchases, type InsiderTrade } from "../src/index.js";

const trade = (overrides: Partial<InsiderTrade>): InsiderTrade => ({
  id: "base",
  ticker: "GME",
  companyName: "GameStop Corp.",
  country: "US",
  filingDate: "2026-10-02T01:00:00Z",
  transactionDate: "2026-10-02",
  transactionCode: "P",
  transactionType: "Acquisition",
  insiderName: "Cohen Ryan",
  insiderCik: "123",
  shares: 700_000,
  pricePerShare: 24.4061,
  totalValue: 17_084_270,
  raw: {},
  ...overrides
});

describe("consolidateInsiderTrades", () => {
  it("keeps only D-REVEAL transaction code P", () => {
    const purchases = onlyOpenMarketPurchases([
      trade({ id: "purchase", transactionCode: "P", transactionType: "Acquisition" }),
      trade({ id: "sale", transactionCode: "S", transactionType: "Disposition" }),
      trade({ id: "exercise", transactionCode: "M", transactionType: "Option Exercise" }),
      trade({ id: "gift", transactionCode: "G", transactionType: "Gift" }),
      trade({ id: "mislabeled-disposition", transactionCode: "P", transactionType: "Disposition" }),
      trade({ id: "negative-purchase", transactionCode: "P", transactionType: "Acquisition", shares: -1_000 })
    ]);

    expect(purchases.map((record) => record.id)).toEqual(["purchase"]);
  });

  it("removes exact economic duplicates and prefers the latest complete record", () => {
    const result = consolidateInsiderTrades([
      trade({ id: "early" }),
      trade({ id: "latest", filingDate: "2026-10-02T21:57:33Z", role: "CEO" })
    ]);

    expect(result.sourceRecordCount).toBe(2);
    expect(result.distinctTransactionCount).toBe(1);
    expect(result.duplicateRecordCount).toBe(1);
    expect(result.trades[0]?.id).toBe("latest");
  });

  it("preserves different same-day lots", () => {
    const result = consolidateInsiderTrades([
      trade({ id: "large" }),
      trade({ id: "small", shares: 3_500, totalValue: 82_074.65 })
    ]);

    expect(result.distinctTransactionCount).toBe(2);
    expect(result.duplicateRecordCount).toBe(0);
  });
});
