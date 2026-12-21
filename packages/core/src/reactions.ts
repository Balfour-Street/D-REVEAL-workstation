import type { DisclosureReaction, InsiderTrade, OhlcvCandle, ReactionOutcome } from "./types.js";

export const day = (s: string) => s.slice(0, 10);
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(day(b)) - Date.parse(day(a))) / 86400000);
export const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  const k = Math.floor(a.length / 2);
  return a.length ? (a[k]! + a[Math.floor((a.length - 1) / 2)]!) / 2 : null;
};
export function summarize(values: number[]) {
  return {
    count: values.length,
    median: median(values),
    mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    positiveRate: values.length ? values.filter((v) => v > 0).length / values.length : null
  };
}
export function distinctWindows(outcomes: ReactionOutcome[], nonOverlapping = false) {
  const seen = new Set<string>();
  let through = "";
  return [...outcomes]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .filter((o) => {
      if (!o.endDate || o.returnPercent === null) return false;
      const key = o.startDate + "/" + o.endDate;
      if (seen.has(key) || (nonOverlapping && o.startDate <= through)) return false;
      seen.add(key);
      through = o.endDate;
      return true;
    });
}
export function reactionStats(reactions: DisclosureReaction[], horizon = 28) {
  const all = reactions.flatMap((r) => r.outcomes.filter((o) => o.horizon === horizon));
  const unique = distinctWindows(all);
  return {
    ...summarize(unique.map((o) => o.returnPercent!)),
    completedLots: all.filter((o) => o.status === "complete").length,
    independentWindows: distinctWindows(unique, true).length,
    excess: summarize(unique.flatMap((o) => (o.excessPercent === null ? [] : [o.excessPercent])))
  };
}

// Use the next close after disclosure. Never substitute a remote first
// candle for a missing entry or a missing exit during a gap in coverage.
export function calculateDisclosureReactions(
  trades: Pick<InsiderTrade, "id" | "ticker" | "filingDate">[],
  candles: OhlcvCandle[],
  horizons: readonly number[] = [7, 14, 28, 90],
  benchmark: OhlcvCandle[] = [],
  asOf = new Date().toISOString().slice(0, 10)
): DisclosureReaction[] {
  const prices = candles
    .filter((c) => c.close > 0 && c.date <= asOf)
    .sort((a, b) => a.date.localeCompare(b.date));
  const reference = new Map(benchmark.filter((c) => c.close > 0).map((c) => [c.date, c.close]));
  const lowerBound = (date: string) => {
    let lo = 0,
      hi = prices.length;
    while (lo < hi) {
      const m = (lo + hi) >>> 1;
      if (prices[m]!.date < date) lo = m + 1;
      else hi = m;
    }
    return prices[lo];
  };
  return trades.map(({ id, ticker, filingDate }) => {
    const filed = day(filingDate);
    const after = (n: number) => new Date(Date.parse(filed) + n * 86400000).toISOString().slice(0, 10);
    const first = prices[0];
    const entry = lowerBound(after(1));
    const covered =
      first && first.date <= filed && entry && daysBetween(filed, entry.date) <= 7 ? entry : undefined;
    const outcomes = horizons.map((horizon): ReactionOutcome => {
      const target = after(horizon);
      const exit = lowerBound(target);
      const complete = covered && exit && exit.date > covered.date && daysBetween(target, exit.date) <= 7;
      const a = covered && reference.get(covered.date),
        b = exit && reference.get(exit.date);
      const bench = complete && a && b ? (b / a - 1) * 100 : null;
      const move = complete ? (exit.close / covered.close - 1) * 100 : null;
      const pending =
        first &&
        first.date <= filed &&
        (covered || (!entry && daysBetween(filed, asOf) <= 7)) &&
        !exit &&
        daysBetween(target, asOf) <= 7;
      return {
        horizon,
        status: complete ? "complete" : pending ? "pending" : "insufficient",
        startDate: covered?.date ?? "",
        startClose: covered?.close ?? null,
        endDate: complete ? exit.date : null,
        endClose: complete ? exit.close : null,
        returnPercent: move,
        benchmarkPercent: bench,
        excessPercent: bench !== null && move !== null ? move - bench : null
      };
    });
    return { eventId: id, ticker, filingDate, outcomes };
  });
}
