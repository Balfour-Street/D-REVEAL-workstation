import type { InsiderTrade } from "./types.js";

export const OPEN_MARKET_PURCHASE_CODE = "P";

export const isOpenMarketPurchase = (
  trade: Pick<InsiderTrade, "transactionCode" | "transactionType" | "shares">
): boolean => {
  const type = trade.transactionType?.trim().toLowerCase() ?? "";
  const isAcquisition = type === "acquisition" || type.includes("purchase") || type.includes("buy");
  return (
    trade.transactionCode?.trim().toUpperCase() === OPEN_MARKET_PURCHASE_CODE &&
    isAcquisition &&
    (trade.shares === undefined || trade.shares > 0)
  );
};

export const onlyOpenMarketPurchases = (trades: InsiderTrade[]): InsiderTrade[] =>
  trades.filter(isOpenMarketPurchase);

export interface ConsolidatedInsiderTrades {
  trades: InsiderTrade[];
  sourceRecordCount: number;
  distinctTransactionCount: number;
  duplicateRecordCount: number;
}

const normalizedNumber = (value: number | undefined, precision: number): string =>
  value === undefined ? "" : value.toFixed(precision);

const transactionKey = (trade: InsiderTrade): string | null => {
  if (trade.shares === undefined && trade.totalValue === undefined) return null;
  return [
    trade.ticker.trim().toUpperCase(),
    trade.insiderName.trim().toLowerCase() || trade.insiderCik?.trim() || "unknown-insider",
    trade.transactionDate.slice(0, 10),
    trade.transactionCode?.trim().toUpperCase() || trade.transactionType?.trim().toLowerCase() || "unknown",
    normalizedNumber(trade.shares, 8),
    normalizedNumber(trade.pricePerShare, 8),
    normalizedNumber(trade.totalValue, 4)
  ].join("|");
};

const completeness = (trade: InsiderTrade): number =>
  [
    trade.transactionCode,
    trade.transactionType,
    trade.insiderCik,
    trade.role,
    trade.shares,
    trade.pricePerShare,
    trade.totalValue,
    trade.sourceUrl
  ].filter((value) => value !== undefined && value !== "").length;

const preferredRecord = (left: InsiderTrade, right: InsiderTrade): InsiderTrade => {
  const scoreDifference = completeness(right) - completeness(left);
  if (scoreDifference !== 0) return scoreDifference > 0 ? right : left;
  return right.filingDate.localeCompare(left.filingDate) > 0 ? right : left;
};

/**
 * Consolidates exact economic duplicates while retaining the most complete,
 * latest D-REVEAL record. Distinct same-day lots remain separate when any
 * transaction amount, price, share count, or classification differs.
 */
export function consolidateInsiderTrades(source: InsiderTrade[]): ConsolidatedInsiderTrades {
  const records = new Map<string, InsiderTrade>();
  for (const trade of source) {
    const economicKey = transactionKey(trade);
    const key = economicKey ? `economic:${economicKey}` : `record:${trade.id}`;
    const existing = records.get(key);
    records.set(key, existing ? preferredRecord(existing, trade) : trade);
  }

  const trades = [...records.values()].sort(
    (left, right) =>
      right.transactionDate.localeCompare(left.transactionDate) ||
      right.filingDate.localeCompare(left.filingDate) ||
      left.id.localeCompare(right.id)
  );
  return {
    trades,
    sourceRecordCount: source.length,
    distinctTransactionCount: trades.length,
    duplicateRecordCount: source.length - trades.length
  };
}

export const roleFilters: Record<string, RegExp> = {
  CEO: /\bCEO\b|chief executive/i,
  CFO: /\bCFO\b|chief financial/i,
  Director: /director/i,
  Owner: /owner|shareholder/i
};
export function matchesRole(t: InsiderTrade, role: string) {
  return !role || Boolean(roleFilters[role]?.test(t.role ?? ""));
}
