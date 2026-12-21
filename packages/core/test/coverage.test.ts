import { it, expect } from "vitest";
import {
  normalizeRoles,
  calculateDisclosureReactions,
  reactionStats,
  median,
  buildConvergenceSignals,
  type InsiderTrade,
  type PoliticianTrade
} from "../src/index.js";
const i = {
  id: "x",
  ticker: "T",
  filingDate: "2026-01-01T21:00:00Z",
  transactionDate: "2025-12-28",
  insiderName: "A",
  companyName: "T",
  country: "US",
  raw: {}
} satisfies InsiderTrade;
const p = {
  id: "P",
  ticker: "T",
  transactionType: "P",
  transactionDate: "2025-12-26",
  reportDate: "2026-01-07",
  politician: { id: "p", fullName: "P" },
  raw: {}
} satisfies PoliticianTrade;
const prices = [1, 2, 29].map((d, k) => ({
  date: "2026-01-" + String(d).padStart(2, "0"),
  close: 100 + k,
  open: 100,
  low: 99,
  high: 104,
  volume: 20
}));
it("retains all role entries per filing", () => {
  expect(normalizeRoles([" CEO, Director ", "CFO", null, ""])).toEqual(["CEO, Director", "CFO"]);
  expect(normalizeRoles("President")).toEqual(["President"]);
});
it("does not invent prehistory for a new listing", () => {
  expect(
    calculateDisclosureReactions([{ ...i, filingDate: "2021-01-01" }], prices)[0]?.outcomes[2]
  ).toMatchObject({ status: "insufficient", returnPercent: null });
});
it("counts unique windows and matches benchmark prices on both dates", () => {
  const r = calculateDisclosureReactions([i, i], prices, [28], prices);
  expect(reactionStats(r)).toMatchObject({ count: 1, completedLots: 2, excess: { median: 0 } });
  expect(median([-4, 2])).toBe(-1);
});
it("uses two timelines and excludes sales from purchase counts", () => {
  const s = buildConvergenceSignals(
    [i],
    [p, { ...p, id: "s", transactionType: "S", transactionDate: "2026-01-10" }]
  )[0]!;
  expect(s.closest).toMatchObject({
    gap: 2,
    disclosureGap: 6,
    knownOn: "2026-01-07",
    laterSale: { id: "s" }
  });
  expect(s.politicianTradeCount).toBe(1);
  expect(buildConvergenceSignals([i], [], new Set(["T"]))[0]?.coverage).toBe("unavailable");
});

import { compareStrategies } from "../src/index.js";
it("delays dual studies until both reports and applies round-trip costs", () => {
  const opts = {
    horizon: 28,
    gap: 10,
    costBps: 25,
    from: "2025-01-01",
    to: "2026-02-10",
    role: "",
    minValue: 0,
    minInsiders: 1,
    minMembers: 1,
    nonOverlap: true
  };
  const candles = [
    ...prices,
    { ...prices[0]!, date: "2026-01-08" },
    { ...prices[1]!, date: "2026-02-04" }
  ].sort((a, b) => a.date.localeCompare(b.date));
  const result = compareStrategies(
    [{ ticker: "T", insiders: [i], congress: [{ ...p, assetType: "ST" }], candles }],
    candles,
    opts
  );
  expect(result.audit.find((a) => a.strategy === "Dual")).toMatchObject({
    knownOn: "2026-01-07",
    outcome: { startDate: "2026-01-08" }
  });
  expect(result.rows.find((r) => r.strategy === "Custom")?.excess.median).toBe(-0.25);
});

it("does not turn a partial sale into a purchase or assign an impossible disclosure date", () => {
  const sale = { ...p, transactionType: "Partial sale" };
  expect(buildConvergenceSignals([i], [sale])[0]?.closest).toBeNull();
  const bad = { ...p, reportDate: "2024-01-01" };
  expect(buildConvergenceSignals([i], [bad])[0]?.closest?.knownOn).toBeNull();
});
