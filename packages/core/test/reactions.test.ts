import { describe, expect, it } from "vitest";
import { calculateDisclosureReactions, type OhlcvCandle } from "../src/index.js";

const candles: OhlcvCandle[] = Array.from({ length: 32 }, (_, index) => ({
  date: new Date(Date.UTC(2026, 0, index + 2)).toISOString().slice(0, 10),
  open: 100 + index,
  high: 101 + index,
  low: 99 + index,
  close: 100 + index,
  volume: 1_000_000
}));

describe("calculateDisclosureReactions", () => {
  it("starts on the first candle after the public filing date", () => {
    const [reaction] = calculateDisclosureReactions(
      [{ id: "event-1", ticker: "TEST", filingDate: "2026-01-03" }],
      candles,
      [7, 28]
    );

    expect(reaction?.outcomes[0]?.startDate).toBe("2026-01-04");
    expect(reaction?.outcomes[0]?.endDate).toBe("2026-01-10");
    expect(reaction?.outcomes[1]?.endDate).toBe("2026-01-31");
  });

  it("returns an incomplete outcome when the horizon is not available", () => {
    const [reaction] = calculateDisclosureReactions(
      [{ id: "event-2", ticker: "TEST", filingDate: "2026-01-30" }],
      candles,
      [28]
    );

    expect(reaction?.outcomes[0]?.returnPercent).toBeNull();
  });
});
