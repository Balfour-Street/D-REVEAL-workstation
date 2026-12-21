import { DRevealError } from "./errors.js";
import { MemoryTtlCache } from "./cache.js";
import type {
  ClusterEvent,
  ClusterFilters,
  CursorPage,
  InsiderTrade,
  InsiderTradeFilters,
  OhlcvCandle,
  PoliticianActivityStats,
  PoliticianIdentity,
  PoliticianMember,
  PoliticianMemberFilters,
  PoliticianProfile,
  PoliticianTrade,
  PoliticianTradeFilters
} from "./types.js";

interface DRevealEnvelope<T> {
  ok?: boolean;
  success?: boolean;
  data?: T;
  meta?: {
    next_cursor?: string | null;
    per_page?: number;
  };
  error?: {
    code?: string;
    message?: string;
  };
}

export interface DRevealClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  cache?: MemoryTtlCache;
}

const compact = (values: Record<string, unknown>): URLSearchParams => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  return params;
};

const numberOrUndefined = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const stringOrUndefined = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

const requiredString = (record: Record<string, unknown>, key: string): string => {
  const value = stringOrUndefined(record[key]);
  if (!value) throw new Error(`D-REVEAL response is missing ${key}`);
  return value;
};

const normalizeDRevealDate = (value: string): string => {
  const trimmed = value.trim();
  const dayFirst = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(trimmed);
  if (dayFirst) {
    const [, day = "01", month = "01", year = "1970", hour, minute, second] = dayFirst;
    const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return hour && minute ? `${date}T${hour}:${minute}:${second ?? "00"}Z` : date;
  }
  const isoWithSpace = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2})?)$/.exec(trimmed);
  return isoWithSpace ? `${isoWithSpace[1]}T${isoWithSpace[2]}Z` : trimmed;
};

const requiredDate = (record: Record<string, unknown>, key: string): string => {
  const date = dateOrUndefined(record[key]);
  if (!date) throw Error(`Invalid D-REVEAL date in ${key}`);
  return date;
};

const dateOrUndefined = (value: unknown): string | undefined => {
  const date = stringOrUndefined(value);
  if (!date) return undefined;
  const normalized = normalizeDRevealDate(date);
  const parsed = new Date(normalized.slice(0, 10));
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === normalized.slice(0, 10)
    ? normalized
    : undefined;
};

export function normalizeRoles(value: unknown): string[] {
  return [
    ...new Set(
      (Array.isArray(value) ? value : [value]).flatMap((item) =>
        typeof item === "string" && item.trim() ? [item.trim()] : []
      )
    )
  ];
}

const mapTrade = (raw: Record<string, unknown>): InsiderTrade => ({
  id: requiredString(raw, "id"),
  ticker: requiredString(raw, "ticker"),
  companyName: stringOrUndefined(raw.company_name) ?? requiredString(raw, "ticker"),
  exchange: stringOrUndefined(raw.exchange),
  country: stringOrUndefined(raw.country) ?? "",
  filingDate: requiredDate(raw, "filing_date"),
  transactionDate: requiredDate(raw, "transaction_date"),
  transactionCode: stringOrUndefined(raw.transaction_code),
  transactionType: stringOrUndefined(raw.transaction_type),
  insiderName: stringOrUndefined(raw.insider_name) ?? "Unknown insider",
  insiderCik: stringOrUndefined(raw.insider_cik),
  roles: normalizeRoles(raw.role),
  role: normalizeRoles(raw.role).join(" · ") || undefined,
  isOfficer: typeof raw.is_officer === "boolean" ? raw.is_officer : undefined,
  shares: numberOrUndefined(raw.shares),
  pricePerShare: numberOrUndefined(raw.price_per_share),
  totalValue: numberOrUndefined(raw.total_value),
  sourceUrl: stringOrUndefined(raw.source_url) ?? stringOrUndefined(raw.filing_url),
  raw
});

const mapCluster = (raw: Record<string, unknown>): ClusterEvent => ({
  id: requiredString(raw, "id"),
  ticker: requiredString(raw, "ticker"),
  companyName: stringOrUndefined(raw.company_name) ?? requiredString(raw, "ticker"),
  country: stringOrUndefined(raw.country) ?? "",
  filingDate: requiredDate(raw, "filing_date"),
  insiderCount: numberOrUndefined(raw.cluster_insider_count) ?? 0,
  totalValue: numberOrUndefined(raw.cluster_total_value),
  raw
});

const mapCandle = (raw: Record<string, unknown>): OhlcvCandle => ({
  date: requiredDate(raw, "date").slice(0, 10),
  open: numberOrUndefined(raw.open) ?? 0,
  high: numberOrUndefined(raw.high) ?? 0,
  low: numberOrUndefined(raw.low) ?? 0,
  close: numberOrUndefined(raw.close) ?? 0,
  volume: numberOrUndefined(raw.volume) ?? 0
});

const mapPoliticianIdentity = (raw: Record<string, unknown>): PoliticianIdentity => ({
  id: stringOrUndefined(raw.id) ?? "unknown-politician",
  fullName: stringOrUndefined(raw.full_name) ?? "Unknown politician",
  bioguideId: stringOrUndefined(raw.bioguide_id),
  party: stringOrUndefined(raw.party),
  chamber: stringOrUndefined(raw.chamber),
  state: stringOrUndefined(raw.state),
  district: stringOrUndefined(raw.district),
  photoUrl: stringOrUndefined(raw.photo_url)
});

const mapPoliticianMember = (raw: Record<string, unknown>): PoliticianMember => ({
  ...mapPoliticianIdentity(raw),
  totalFilings: numberOrUndefined(raw.total_trades) ?? numberOrUndefined(raw.total_filings) ?? 0,
  lastFilingDate: dateOrUndefined(raw.last_trade_date) ?? dateOrUndefined(raw.last_filing_date)
});

const mapPoliticianProfile = (raw: Record<string, unknown>): PoliticianProfile => {
  const stats = raw.stats && typeof raw.stats === "object" ? (raw.stats as Record<string, unknown>) : {};
  const topTickers = Array.isArray(raw.top_tickers) ? (raw.top_tickers as Record<string, unknown>[]) : [];
  const member = mapPoliticianMember(raw);
  return {
    ...member,
    stats: {
      totalFilings:
        numberOrUndefined(stats.total_trades) ??
        numberOrUndefined(stats.total_filings) ??
        member.totalFilings,
      totalAcquisitions:
        numberOrUndefined(stats.total_purchases) ?? numberOrUndefined(stats.total_acquisitions) ?? 0,
      totalDispositions:
        numberOrUndefined(stats.total_sales) ?? numberOrUndefined(stats.total_dispositions) ?? 0,
      totalVolume: numberOrUndefined(stats.total_volume) ?? 0
    },
    topTickers: topTickers
      .map((ticker) => ({
        ticker: stringOrUndefined(ticker.ticker) ?? "",
        filingCount: numberOrUndefined(ticker.trade_count) ?? numberOrUndefined(ticker.filing_count) ?? 0
      }))
      .filter((ticker) => ticker.ticker)
  };
};

const mapPoliticianTrade = (raw: Record<string, unknown>, fallback?: PoliticianIdentity): PoliticianTrade => {
  const identity =
    raw.politicians && typeof raw.politicians === "object"
      ? (raw.politicians as Record<string, unknown>)
      : {};

  return {
    id: requiredString(raw, "id"),
    ticker: requiredString(raw, "ticker"),
    transactionType: stringOrUndefined(raw.transaction_type),
    transactionDate: requiredDate(raw, "transaction_date"),
    amountMid: numberOrUndefined(raw.amount_mid),
    amountMin: numberOrUndefined(raw.amount_min),
    amountMax: numberOrUndefined(raw.amount_max),
    assetName: stringOrUndefined(raw.asset_name),
    assetType: stringOrUndefined(raw.asset_type),
    owner: stringOrUndefined(raw.owner) ?? stringOrUndefined(raw.owner_type),
    reportDate: dateOrUndefined(raw.report_date),
    priceAtTrade: numberOrUndefined(raw.price_at_trade),
    currentPrice: numberOrUndefined(raw.current_price),
    gainLossPercent: numberOrUndefined(raw.gain_loss_pct),
    description: stringOrUndefined(raw.description),
    politician: Object.keys(identity).length
      ? mapPoliticianIdentity(identity)
      : (fallback ?? mapPoliticianIdentity({})),
    raw
  };
};

const mapUsablePoliticianTrades = (
  records: Record<string, unknown>[],
  fallback?: PoliticianIdentity
): PoliticianTrade[] =>
  records.flatMap((record) => {
    // Congressional feeds can contain valid non-ticker assets. They still count in
    // D-REVEAL's member statistics, but cannot participate in stock-level views.
    if (
      !stringOrUndefined(record.id) ||
      !stringOrUndefined(record.ticker) ||
      !stringOrUndefined(record.transaction_date)
    ) {
      return [];
    }
    return [mapPoliticianTrade(record, fallback)];
  });

export class DRevealClient {
  readonly #apiKey: string;
  readonly #baseUrl: string;
  readonly #fetch: typeof globalThis.fetch;
  readonly #cache: MemoryTtlCache;

  constructor(options: DRevealClientOptions) {
    if (!options.apiKey) throw new Error("D_REVEAL_API_KEY is required");
    this.#apiKey = options.apiKey;
    this.#baseUrl = (options.baseUrl ?? "https://www.dreveal.io").replace(/\/$/, "");
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#cache = options.cache ?? new MemoryTtlCache();
  }

  async #get<T>(path: string, query?: URLSearchParams, ttlMs = 30_000): Promise<DRevealEnvelope<T>> {
    const url = new URL(path, this.#baseUrl);
    if (query) url.search = query.toString();
    const key = url.toString();
    const cached = this.#cache.get<DRevealEnvelope<T>>(key);
    if (cached) return cached;

    const response = await this.#request(url);
    const payload = (await response.json()) as DRevealEnvelope<T>;
    if (response.ok && !payload.error && payload.data == null) throw new Error("Missing D-REVEAL data.");
    if (!response.ok || payload.ok === false || payload.success === false || payload.error) {
      throw new DRevealError(payload.error?.message ?? `D-REVEAL request failed (${response.status})`, {
        status: response.status,
        ...(payload.error?.code ? { code: payload.error.code } : {})
      });
    }
    return this.#cache.set(key, payload, ttlMs);
  }

  requests = 0;
  #times: number[] = [];
  async #pace() {
    for (;;) {
      const now = Date.now();
      this.#times = this.#times.filter((t) => now - t < 60000);
      if (this.#times.length < 175) {
        this.#times.push(now);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, Math.max(5, 60010 - now + this.#times[0]!)));
    }
  }
  async #request(url: URL): Promise<Response> {
    for (let i = 0; ; i++) {
      let delay = 500 * 2 ** i;
      try {
        await this.#pace();
        this.requests++;
        const response = await this.#fetch(url, {
          signal: AbortSignal.timeout(20000),
          headers: {
            accept: "application/json",
            authorization: `Bearer ${this.#apiKey}`
          }
        });

        if (
          (response.status === 500 && /\/(trades|insiders)\//.test(url.pathname)) ||
          i >= 2 ||
          ![408, 429, 500, 502, 503, 504].includes(response.status)
        )
          return response;
        const wait = Number(response.headers.get("retry-after"));
        if (wait > 90) return response;
        if (wait > 0) delay = wait * 1000;
        await response.body?.cancel();
      } catch (error) {
        if (i >= 2) throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  async listInsiderTrades(filters: InsiderTradeFilters = {}): Promise<CursorPage<InsiderTrade>> {
    const query = compact({
      ticker: filters.ticker,
      country: filters.country,
      transaction: filters.transaction,
      from: filters.from,
      to: filters.to,
      min_value: filters.minValue,
      clusters_only: filters.clustersOnly,
      limit: filters.limit,
      cursor: filters.cursor
    });
    const envelope = await this.#get<Record<string, unknown>[]>("/d-insider/api/v1/trades", query);
    return {
      data: (envelope.data ?? []).map(mapTrade),
      nextCursor: envelope.meta?.next_cursor ?? null,
      ...(envelope.meta?.per_page ? { perPage: envelope.meta.per_page } : {})
    };
  }

  async listAllInsiderTrades(
    filters: Omit<InsiderTradeFilters, "limit" | "cursor"> = {}
  ): Promise<InsiderTrade[]> {
    const records: InsiderTrade[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;

    do {
      const page = await this.listInsiderTrades({
        ...filters,
        limit: 100,
        ...(cursor ? { cursor } : {})
      });
      for (const trade of page.data) {
        if (!seenIds.has(trade.id)) {
          seenIds.add(trade.id);
          records.push(trade);
        }
      }
      const nextCursor = page.nextCursor ?? undefined;
      if (!nextCursor) break;
      if (seenCursors.has(nextCursor)) throw new Error("Repeated D-REVEAL cursor. Coverage is incomplete.");
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    } while (cursor);

    return records;
  }

  async listClusters(filters: ClusterFilters = {}): Promise<CursorPage<ClusterEvent>> {
    const query = compact({
      ticker: filters.ticker,
      country: filters.country,
      from: filters.from,
      to: filters.to,
      limit: filters.limit,
      cursor: filters.cursor
    });
    const envelope = await this.#get<Record<string, unknown>[]>("/d-insider/api/v1/clusters", query);
    return {
      data: (envelope.data ?? []).map(mapCluster),
      nextCursor: envelope.meta?.next_cursor ?? null,
      ...(envelope.meta?.per_page ? { perPage: envelope.meta.per_page } : {})
    };
  }

  async listPoliticians(filters: PoliticianMemberFilters = {}): Promise<CursorPage<PoliticianMember>> {
    const query = compact({
      search: filters.search,
      party: filters.party,
      state: filters.state,
      chamber: filters.chamber,
      sort: filters.sort,
      active: filters.active,
      limit: filters.limit,
      cursor: filters.cursor
    });
    const envelope = await this.#get<Record<string, unknown>[]>(
      "/d-insider/api/v1/politicians",
      query,
      5 * 60 * 1000
    );
    return {
      data: (envelope.data ?? []).map(mapPoliticianMember),
      nextCursor: envelope.meta?.next_cursor ?? null,
      ...(envelope.meta?.per_page ? { perPage: envelope.meta.per_page } : {})
    };
  }

  async listAllPoliticians(
    filters: Omit<PoliticianMemberFilters, "limit" | "cursor"> = {}
  ): Promise<PoliticianMember[]> {
    const records: PoliticianMember[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;
    do {
      // Filing-count pagination can cycle back to page one once the roster reaches
      // members with zero filings. Page by name, then rank the complete directory.
      const page = await this.listPoliticians({
        ...filters,
        sort: "name",
        limit: 100,
        ...(cursor ? { cursor } : {})
      });
      for (const politician of page.data) {
        if (!seenIds.has(politician.id)) {
          seenIds.add(politician.id);
          records.push(politician);
        }
      }
      const nextCursor = page.nextCursor ?? undefined;
      if (!nextCursor) break;
      if (seenCursors.has(nextCursor)) throw new Error("Repeated D-REVEAL cursor. Coverage is incomplete.");
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    } while (cursor);
    if (filters.sort === "name") return records;
    // Stable sort keeps the alphabetical order for tied values.
    return records.sort((a, b) =>
      filters.sort === "last_filing_date"
        ? (b.lastFilingDate ?? "").localeCompare(a.lastFilingDate ?? "")
        : b.totalFilings - a.totalFilings
    );
  }

  async getPoliticianProfile(id: string): Promise<PoliticianProfile> {
    const envelope = await this.#get<Record<string, unknown>>(
      `/d-insider/api/v1/politicians/${encodeURIComponent(id)}`,
      undefined,
      5 * 60 * 1000
    );
    if (!envelope.data) throw new Error(`D-REVEAL returned no politician profile for ${id}`);
    return mapPoliticianProfile(envelope.data);
  }

  async getPoliticianStats(): Promise<PoliticianActivityStats> {
    const envelope = await this.#get<Record<string, unknown>>(
      "/d-insider/api/v1/politicians/stats",
      undefined,
      5 * 60 * 1000
    );
    const raw = envelope.data ?? {};
    return {
      totalPoliticians: numberOrUndefined(raw.total_politicians) ?? 0,
      activePoliticians: numberOrUndefined(raw.active_politicians) ?? 0,
      totalFilings: numberOrUndefined(raw.total_trades) ?? numberOrUndefined(raw.total_filings) ?? 0,
      recentFilings: numberOrUndefined(raw.recent_trades) ?? numberOrUndefined(raw.recent_filings) ?? 0,
      totalAcquisitions: numberOrUndefined(raw.total_buys) ?? numberOrUndefined(raw.total_acquisitions) ?? 0,
      totalDispositions: numberOrUndefined(raw.total_sells) ?? numberOrUndefined(raw.total_dispositions) ?? 0,
      totalVolumeUsd: numberOrUndefined(raw.total_volume_usd) ?? 0
    };
  }

  async listPoliticianTrades(filters: PoliticianTradeFilters = {}): Promise<CursorPage<PoliticianTrade>> {
    const query = compact({
      ticker: filters.ticker,
      politician: filters.politician,
      party: filters.party,
      state: filters.state,
      chamber: filters.chamber,
      type: filters.type,
      asset_type: filters.assetType,
      from: filters.from,
      to: filters.to,
      min_amount: filters.minAmount,
      limit: filters.limit,
      cursor: filters.cursor
    });
    const envelope = await this.#get<Record<string, unknown>[]>(
      "/d-insider/api/v1/politicians/trades",
      query,
      60_000
    );
    return {
      data: mapUsablePoliticianTrades(envelope.data ?? []),
      nextCursor: envelope.meta?.next_cursor ?? null,
      ...(envelope.meta?.per_page ? { perPage: envelope.meta.per_page } : {})
    };
  }

  async listAllPoliticianTrades(
    filters: Omit<PoliticianTradeFilters, "limit" | "cursor"> = {}
  ): Promise<PoliticianTrade[]> {
    const records: PoliticianTrade[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;

    do {
      const page = await this.listPoliticianTrades({
        ...filters,
        limit: 100,
        ...(cursor ? { cursor } : {})
      });
      for (const trade of page.data) {
        if (!seenIds.has(trade.id)) {
          seenIds.add(trade.id);
          records.push(trade);
        }
      }
      const nextCursor = page.nextCursor ?? undefined;
      if (!nextCursor) break;
      if (seenCursors.has(nextCursor)) throw new Error("Repeated D-REVEAL cursor. Coverage is incomplete.");
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    } while (cursor);

    return records;
  }

  async listPoliticianTradesById(
    id: string,
    filters: Omit<PoliticianTradeFilters, "politician" | "party" | "state" | "chamber"> = {},
    identity?: PoliticianIdentity
  ): Promise<CursorPage<PoliticianTrade>> {
    const query = compact({
      ticker: filters.ticker,
      type: filters.type,
      asset_type: filters.assetType,
      from: filters.from,
      to: filters.to,
      min_amount: filters.minAmount,
      limit: filters.limit,
      cursor: filters.cursor
    });
    const envelope = await this.#get<Record<string, unknown>[]>(
      `/d-insider/api/v1/politicians/${encodeURIComponent(id)}/trades`,
      query,
      60_000
    );
    return {
      data: mapUsablePoliticianTrades(envelope.data ?? [], identity),
      nextCursor: envelope.meta?.next_cursor ?? null,
      ...(envelope.meta?.per_page ? { perPage: envelope.meta.per_page } : {})
    };
  }

  async listAllPoliticianTradesById(
    id: string,
    filters: Omit<
      PoliticianTradeFilters,
      "politician" | "party" | "state" | "chamber" | "limit" | "cursor"
    > = {},
    identity?: PoliticianIdentity
  ): Promise<PoliticianTrade[]> {
    const records: PoliticianTrade[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await this.listPoliticianTradesById(
        id,
        { ...filters, limit: 100, ...(cursor ? { cursor } : {}) },
        identity
      );
      for (const trade of page.data) {
        if (!seenIds.has(trade.id)) {
          seenIds.add(trade.id);
          records.push(trade);
        }
      }
      const nextCursor = page.nextCursor ?? undefined;
      if (!nextCursor) break;
      if (seenCursors.has(nextCursor)) throw new Error("Repeated D-REVEAL cursor. Coverage is incomplete.");
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    } while (cursor);
    return records;
  }

  async listPoliticianTradesByTicker(
    tickers: string | string[],
    filters: Pick<PoliticianTradeFilters, "type" | "from" | "to" | "limit" | "cursor"> = {}
  ): Promise<CursorPage<PoliticianTrade>> {
    const query = compact({
      ticker: (Array.isArray(tickers) ? tickers : [tickers]).map((ticker) => ticker.toUpperCase()).join(","),
      type: filters.type,
      from: filters.from,
      to: filters.to,
      limit: filters.limit,
      cursor: filters.cursor
    });
    const envelope = await this.#get<Record<string, unknown>[]>(
      "/d-insider/api/v1/politicians/by-ticker",
      query,
      60_000
    );
    return {
      data: mapUsablePoliticianTrades(envelope.data ?? []),
      nextCursor: envelope.meta?.next_cursor ?? null,
      ...(envelope.meta?.per_page ? { perPage: envelope.meta.per_page } : {})
    };
  }

  async listAllPoliticianTradesByTicker(
    tickers: string | string[],
    filters: Pick<PoliticianTradeFilters, "type" | "from" | "to"> = {}
  ): Promise<PoliticianTrade[]> {
    const records: PoliticianTrade[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await this.listPoliticianTradesByTicker(tickers, {
        ...filters,
        limit: 100,
        ...(cursor ? { cursor } : {})
      });
      for (const trade of page.data) {
        if (!seenIds.has(trade.id)) {
          seenIds.add(trade.id);
          records.push(trade);
        }
      }
      const nextCursor = page.nextCursor ?? undefined;
      if (!nextCursor) break;
      if (seenCursors.has(nextCursor)) throw new Error("Repeated D-REVEAL cursor. Coverage is incomplete.");
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    } while (cursor);
    return records;
  }

  async company(ticker: string) {
    return (
      await this.#get<Record<string, unknown>>(
        `/d-insider/api/v1/companies/${encodeURIComponent(ticker)}`,
        undefined,
        3600000
      )
    ).data;
  }
  async detail(id: string) {
    const data = (
      await this.#get<Record<string, unknown>>(
        `/d-insider/api/v1/trades/${encodeURIComponent(id)}`,
        undefined,
        3600000
      )
    ).data;
    return data ? mapTrade(data) : null;
  }
  async insider(cik: string) {
    return (
      await this.#get<{ insider: unknown; trades: Record<string, unknown>[] }>(
        `/d-insider/api/v1/insiders/${encodeURIComponent(cik)}`,
        undefined,
        3600000
      )
    ).data;
  }
  async shadow(filters: {
    market?: string | undefined;
    severity?: string | undefined;
    category?: string | undefined;
    cursor?: string | undefined;
    from?: string | undefined;
  }) {
    const page = await this.#get<ShadowSignal[]>(
      "/d-insider/api/v1/shadow-flow/signals",
      compact({ ...filters, limit: 100 }),
      300000
    );
    return { data: page.data ?? [], nextCursor: page.meta?.next_cursor ?? null };
  }
  async getStockHistory(ticker: string, range: { from?: string; to?: string } = {}): Promise<OhlcvCandle[]> {
    const query = compact(range);
    const envelope = await this.#get<Record<string, unknown>[]>(
      `/d-insider/api/v1/stock-history/${encodeURIComponent(ticker.toUpperCase())}`,
      query,
      60 * 60 * 1000
    );
    return (envelope.data ?? [])
      .map(mapCandle)
      .filter((c) => c.close > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
  }
}

export interface ShadowSignal {
  id: string;
  report_date: string;
  anomaly_type: string;
  severity: string;
  headline: string;
  market: { id: string; display_name: string; display_ticker: string; category: string };
}
