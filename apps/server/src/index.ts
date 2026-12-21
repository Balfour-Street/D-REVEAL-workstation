import { registerWorkspace } from "./workspace.js";
import { WorkstationStore } from "./store.js";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { z } from "zod";
import {
  buildConvergenceSignals,
  buildCongressSnapshot,
  calculateDisclosureReactions,
  consolidateInsiderTrades,
  onlyOpenMarketPurchases,
  type CongressSnapshot,
  DRevealError,
  type ConvergenceSignal,
  type DisclosureReaction,
  type InsiderTrade,
  type OhlcvCandle
} from "@dreveal/core";
import { Investigator } from "@dreveal/research";
import { dReveal, providers, search } from "./composition.js";
import { runtimeConfig } from "./config.js";

const directory =
  process.env.WORKSTATION_DATA_DIR || fileURLToPath(new URL("../../../.local/", import.meta.url));
mkdirSync(directory, { recursive: true, mode: 0o700 });
const store = new WorkstationStore(join(directory, "workstation.sqlite"));
const app = Fastify({ logger: true });
app.addHook("onRequest", async (request, reply) => {
  if (!["127.0.0.1", "localhost"].includes(request.hostname))
    return reply.code(403).send({ error: "Local requests only" });
  if (
    request.headers.origin &&
    ![
      "http://127.0.0.1:4317",
      "http://localhost:4317",
      "http://localhost:4318",
      "http://127.0.0.1:4318"
    ].includes(request.headers.origin)
  )
    return reply.code(403).send({ error: "Unknown origin" });
  reply.header("Cache-Control", "no-store");
});

const activeWindowStart = (days = 35) => {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - days);
  return start.toISOString().slice(0, 10);
};

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  task: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      const item = items[currentIndex];
      if (item !== undefined) results[currentIndex] = await task(item);
    }
  });
  await Promise.all(workers);
  return results;
}

const universeCacheTtlMs = 5 * 60 * 1000;
const congressCacheTtlMs = 10 * 60 * 1000;
let activeUniverseCache: { fetchedAt: string; expiresAt: number; data: InsiderTrade[] } | null = null;
let activeUniverseInFlight: Promise<InsiderTrade[]> | null = null;

async function loadActiveUniverse(): Promise<InsiderTrade[]> {
  if (activeUniverseCache && activeUniverseCache.expiresAt > Date.now()) return activeUniverseCache.data;
  if (activeUniverseInFlight) return activeUniverseInFlight;
  activeUniverseInFlight = (async () => {
    const prior = store.read<{ full: number; trades: InsiderTrade[] }>("universe");
    const since =
      prior && Date.now() - prior.data.full < 7200000 ? activeWindowStart(2) : activeWindowStart();
    const fresh = (await dReveal.listAllInsiderTrades({ from: since, transaction: "P" })).filter(
      (t) => t.filingDate.slice(0, 10) >= activeWindowStart()
    );
    const previous = prior?.data.trades ?? [];
    const existing = new Set(fresh.map((t) => t.id));
    const keep = previous.filter(
      (t) =>
        t.filingDate.slice(0, 10) >= activeWindowStart() &&
        t.filingDate.slice(0, 10) < since &&
        !existing.has(t.id)
    );
    const data = consolidateInsiderTrades(onlyOpenMarketPurchases([...keep, ...fresh])).trades;
    if (prior) {
      const ids = new Set(previous.map((t) => t.id)),
        watched = new Set(store.watches());
      for (const t of data)
        if (watched.has(t.ticker.toUpperCase()) && !ids.has(t.id))
          store.notify(
            t.id,
            t.ticker,
            `${t.insiderName} · ${t.role ?? "Purchase"} · filed ${t.filingDate.slice(0, 10)}`
          );
    }
    store.recordFilings(data);
    store.put("universe", {
      full: since === activeWindowStart() ? Date.now() : prior!.data.full,
      trades: data
    });
    activeUniverseCache = {
      data,
      fetchedAt: new Date().toISOString(),
      expiresAt: Date.now() + universeCacheTtlMs
    };
    return data;
  })().finally(() => {
    activeUniverseInFlight = null;
  });
  return activeUniverseInFlight;
}

interface ConvergencePayload {
  history: import("@dreveal/core").PoliticianTrade[];
  insiders: InsiderTrade[];
  failed: string[];
  data: ConvergenceSignal[];
  meta: { tickersScanned: number; politicianQueriesFailed: number; overlapCount: number };
}

let convergenceCache: { expiresAt: number; data: ConvergencePayload } | null = null;
let convergenceInFlight: Promise<ConvergencePayload> | null = null;

async function loadConvergence(): Promise<ConvergencePayload> {
  if (convergenceCache && convergenceCache.expiresAt > Date.now()) return convergenceCache.data;
  if (convergenceInFlight) return convergenceInFlight;
  convergenceInFlight = (async () => {
    const insiders = await loadActiveUniverse();
    const tickers = [...new Set(insiders.map((trade) => trade.ticker.toUpperCase()))];
    const tickerChunks = Array.from({ length: Math.ceil(tickers.length / 100) }, (_, index) =>
      tickers.slice(index * 100, (index + 1) * 100)
    );
    const politicianResults = await mapWithConcurrency(tickerChunks, 3, async (chunk) => {
      try {
        return {
          failedTickers: [] as string[],
          trades: await dReveal.listAllPoliticianTradesByTicker(chunk)
        };
      } catch {
        return { failedTickers: chunk, trades: [] };
      }
    });
    const history = politicianResults.flatMap((result) => result.trades);
    const unavailable = new Set(politicianResults.flatMap((result) => result.failedTickers));
    const data = buildConvergenceSignals(insiders, history, unavailable);
    const payload = {
      data,
      history,
      insiders,
      failed: [...unavailable],
      meta: {
        tickersScanned: tickers.length,
        politicianQueriesFailed: politicianResults.reduce(
          (sum, result) => sum + result.failedTickers.length,
          0
        ),
        overlapCount: data.filter((signal) => signal.politicianTradeCount > 0).length
      }
    } satisfies ConvergencePayload;
    convergenceCache = {
      data: payload,
      expiresAt: Date.now() + (payload.meta.politicianQueriesFailed === 0 ? universeCacheTtlMs : 30_000)
    };
    return payload;
  })().finally(() => {
    convergenceInFlight = null;
  });
  return convergenceInFlight;
}

let congressCache: { expiresAt: number; data: CongressSnapshot } | null = null;
let congressInFlight: Promise<CongressSnapshot> | null = null;
const congressProfileCache = new Map<
  string,
  { expiresAt: number; data: CongressSnapshot["profiles"][number] }
>();
const congressProfileInFlight = new Map<string, Promise<CongressSnapshot["profiles"][number]>>();

async function loadCongress(): Promise<CongressSnapshot> {
  if (congressCache && congressCache.expiresAt > Date.now()) return congressCache.data;
  if (congressInFlight) return congressInFlight;
  congressInFlight = Promise.all([
    dReveal.listAllPoliticians({ active: true, sort: "total_filings" }),
    dReveal.listAllPoliticianTrades({ from: activeWindowStart() }),
    dReveal.getPoliticianStats()
  ])
    .then(([members, recentTrades, stats]) => {
      const recent = buildCongressSnapshot(recentTrades);
      const recentById = new Map(recent.profiles.map((profile) => [profile.id, profile]));
      const profiles = members.map((member) => {
        const activity = recentById.get(member.id);
        return {
          id: member.id,
          fullName: member.fullName,
          bioguideId: member.bioguideId,
          party: member.party,
          chamber: member.chamber,
          state: member.state,
          district: member.district,
          photoUrl: member.photoUrl,
          tradeCount: member.totalFilings,
          buyCount: activity?.buyCount ?? 0,
          sellCount: activity?.sellCount ?? 0,
          disclosedValue: activity?.disclosedValue ?? 0,
          latestTradeDate: member.lastFilingDate ?? activity?.latestTradeDate ?? "",
          tickers: activity?.tickers ?? [],
          latestTrades: activity?.latestTrades ?? []
        };
      });
      const data: CongressSnapshot = {
        profiles,
        meta: {
          disclosureCount:
            stats.totalFilings || members.reduce((sum, member) => sum + member.totalFilings, 0),
          politicianCount: stats.activePoliticians || members.length,
          tickerCount: recent.meta.tickerCount,
          buyCount: stats.totalAcquisitions,
          sellCount: stats.totalDispositions,
          disclosedValue: stats.totalVolumeUsd,
          dateFrom: recent.meta.dateFrom,
          dateTo: recent.meta.dateTo
        }
      };
      congressCache = { data, expiresAt: Date.now() + congressCacheTtlMs };
      return data;
    })
    .finally(() => {
      congressInFlight = null;
    });
  return congressInFlight;
}

async function loadCongressProfile(id: string): Promise<CongressSnapshot["profiles"][number]> {
  const normalized = id.toLowerCase();
  const cached = congressProfileCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  const inFlight = congressProfileInFlight.get(normalized);
  if (inFlight) return inFlight;
  const request = dReveal
    .getPoliticianProfile(normalized)
    .then(async (profile) => {
      const trades = await dReveal.listAllPoliticianTradesById(normalized, {}, profile);
      const built = buildCongressSnapshot(trades).profiles[0];
      const data = {
        id: profile.id,
        fullName: profile.fullName,
        bioguideId: profile.bioguideId,
        party: profile.party,
        chamber: profile.chamber,
        state: profile.state,
        district: profile.district,
        photoUrl: profile.photoUrl,
        tradeCount: profile.stats.totalFilings,
        buyCount: profile.stats.totalAcquisitions,
        sellCount: profile.stats.totalDispositions,
        disclosedValue: profile.stats.totalVolume,
        latestTradeDate: profile.lastFilingDate ?? built?.latestTradeDate ?? "",
        tickers:
          built?.tickers ??
          profile.topTickers.map((ticker) => ({
            ticker: ticker.ticker,
            tradeCount: ticker.filingCount,
            buyCount: 0,
            sellCount: 0,
            disclosedValue: 0,
            latestTradeDate: ""
          })),
        latestTrades: built?.latestTrades ?? []
      } satisfies CongressSnapshot["profiles"][number];
      congressProfileCache.set(normalized, { data, expiresAt: Date.now() + congressCacheTtlMs });
      return data;
    })
    .finally(() => congressProfileInFlight.delete(normalized));
  congressProfileInFlight.set(normalized, request);
  return request;
}

interface StockPayload {
  trades: InsiderTrade[];
  candles: OhlcvCandle[];
  reactions: DisclosureReaction[];
  availability: "active" | "no_active_purchase";
}

const stockCache = new Map<string, { expiresAt: number; data: StockPayload }>();
const stockInFlight = new Map<string, Promise<StockPayload>>();

async function loadStockEvidence(ticker: string): Promise<StockPayload> {
  const normalized = ticker.toUpperCase();
  const cached = stockCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  const inFlight = stockInFlight.get(normalized);
  if (inFlight) return inFlight;
  const request = loadActiveUniverse()
    .then(async (activeTrades) => {
      if (!activeTrades.some((trade) => trade.ticker.toUpperCase() === normalized)) {
        const payload: StockPayload = {
          trades: [],
          candles: [],
          reactions: [],
          availability: "no_active_purchase"
        };
        stockCache.set(normalized, { data: payload, expiresAt: Date.now() + universeCacheTtlMs });
        return payload;
      }
      const [sourceTrades, candles, benchmark] = await Promise.all([
        dReveal.listAllInsiderTrades({ ticker: normalized, transaction: "P" }),
        dReveal.getStockHistory(normalized),
        dReveal.getStockHistory("SPY").catch(() => [])
      ]);
      const trades = consolidateInsiderTrades(
        onlyOpenMarketPurchases(sourceTrades.filter((t) => t.ticker.toUpperCase() === normalized))
      ).trades;
      const payload: StockPayload = {
        trades,
        candles,
        reactions: calculateDisclosureReactions(trades, candles, undefined, benchmark),
        availability: "active"
      };
      stockCache.set(normalized, { data: payload, expiresAt: Date.now() + universeCacheTtlMs });
      return payload;
    })
    .finally(() => {
      stockInFlight.delete(normalized);
    });
  stockInFlight.set(normalized, request);
  return request;
}

await app.register(cors, {
  origin: ["http://127.0.0.1:4317", "http://localhost:4317"],
  methods: ["GET", "POST"]
});

registerWorkspace(app, store, dReveal);
app.get("/api/health", async () => ({
  status: "ok",
  core: {
    dReveal: { configured: Boolean(runtimeConfig.dReveal.apiKey) }
  },
  search: {
    brave: { configured: Boolean(runtimeConfig.brave.apiKey) }
  },
  providers: Object.fromEntries(
    [...providers.entries()].map(([id, provider]) => [
      id,
      {
        configured:
          id === "ollama" ||
          Boolean((runtimeConfig.providers as Record<string, { apiKey?: string }>)[id]?.apiKey),
        model: provider.model,
        capabilities: provider.capabilities
      }
    ])
  )
}));

app.get("/api/dreveal/trades", async (request) => {
  const query = z
    .object({
      ticker: z.string().trim().min(1).optional(),
      country: z.string().trim().min(1).optional(),
      transaction: z.literal("P").optional(),
      minValue: z.coerce.number().min(0).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(24),
      all: z.enum(["true", "false"]).optional(),
      active: z.enum(["true", "false"]).optional(),
      clustersOnly: z.enum(["true", "false"]).optional()
    })
    .parse(request.query);

  const filters = {
    ...(query.ticker ? { ticker: query.ticker.toUpperCase() } : {}),
    ...(query.country ? { country: query.country } : {}),
    transaction: "P",
    ...(query.minValue !== undefined ? { minValue: query.minValue } : {}),
    ...(query.active === "true" ? { from: activeWindowStart() } : {}),
    ...(query.clustersOnly ? { clustersOnly: query.clustersOnly === "true" } : {})
  };
  if (query.all === "true") {
    const hasUserFilters = Boolean(
      query.ticker || query.country || query.minValue !== undefined || query.clustersOnly
    );
    const data =
      query.active === "true" && !hasUserFilters
        ? await loadActiveUniverse()
        : consolidateInsiderTrades(onlyOpenMarketPurchases(await dReveal.listAllInsiderTrades(filters)))
            .trades;
    return {
      data,
      nextCursor: null,
      perPage: data.length,
      fetchedAt: hasUserFilters ? new Date().toISOString() : activeUniverseCache?.fetchedAt,
      requests: dReveal.requests
    };
  }
  const page = await dReveal.listInsiderTrades({ ...filters, limit: query.limit });
  return { ...page, data: consolidateInsiderTrades(onlyOpenMarketPurchases(page.data)).trades };
});

app.get("/api/dreveal/clusters", async (request) => {
  const query = z.object({ limit: z.coerce.number().int().min(1).max(100).default(24) }).parse(request.query);
  return dReveal.listClusters({ limit: query.limit });
});

app.get("/api/dreveal/source/:id", async (request) => {
  const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
  const detail = await dReveal.detail(id);
  return { url: detail?.sourceUrl ?? null };
});
app.get("/api/dreveal/stock/:ticker", async (request) => {
  const params = z.object({ ticker: z.string().trim().min(1).max(20) }).parse(request.params);
  return loadStockEvidence(params.ticker);
});

app.get("/api/dreveal/convergence", async (request) => {
  const { view } = z.object({ view: z.literal("inputs").optional() }).parse(request.query);
  const payload = await loadConvergence();
  if (view === "inputs") {
    const compact = <T extends { raw: unknown }>({ raw, ...row }: T) => ({ ...row, raw: {} });
    return {
      insiders: payload.insiders.map(compact),
      history: payload.history.map(compact),
      failed: payload.failed
    };
  }
  return payload;
});

app.get("/api/dreveal/congress", async (request) => {
  z.object({}).parse(request.query);
  return loadCongress();
});

app.get("/api/dreveal/congress/:id", async (request) => {
  const params = z.object({ id: z.string().trim().min(1).max(120) }).parse(request.params);
  return loadCongressProfile(params.id);
});

app.get("/api/reports", async () => store.reports());
app.get("/api/reports/:id", async (request, reply) => {
  const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
  return store.report(id) ?? reply.code(404).send({ error: "Report not found" });
});
app.post("/api/investigate", async (request, reply) => {
  const input = z
    .object({
      ticker: z.string().trim().min(1).max(20),
      question: z.string().trim().min(5).max(2_000),
      provider: z.enum(["openai", "anthropic", "openrouter", "ollama"]),
      parent: z.string().uuid().optional(),
      tradeId: z.string().max(120).optional(),
      webSearch: z.boolean().default(false),
      webFreshness: z.enum(["pd", "pw", "pm", "py"]).default("pm")
    })
    .parse(request.body);
  const model = providers.get(input.provider);
  if (!model) return reply.code(400).send({ error: `Provider ${input.provider} is not configured.` });

  const investigator = new Investigator({
    dReveal,
    model,
    ...(search ? { search } : {})
  });
  const prior = input.parent ? store.report(input.parent) : null;
  if (input.parent && (!prior || prior.ticker !== input.ticker.toUpperCase()))
    return reply.code(400).send({ error: "Follow-up ticker must match the prior report." });
  const result = await investigator.investigate({
    ...(input.tradeId ? { tradeId: input.tradeId } : {}),
    ...(prior ? { prior: { question: prior.question, report: prior.report.slice(0, 5000) } } : {}),
    ticker: input.ticker,
    question: input.question,
    webSearch: input.webSearch,
    webFreshness: input.webFreshness
  });
  return store.save(result, input.parent);
});

app.setErrorHandler((error, _request, reply) => {
  if (error instanceof DRevealError) {
    return reply.code(error.status >= 400 && error.status < 600 ? error.status : 502).send({
      error: error.message,
      code: error.code ?? "D_REVEAL_ERROR"
    });
  }
  if (error instanceof z.ZodError) {
    return reply.code(400).send({ error: "Invalid request", details: error.issues });
  }
  app.log.error(error);
  return reply.code(500).send({ error: error instanceof Error ? error.message : "Unexpected error" });
});

const autoSync = setInterval(() => {
  if (store.watches().length) void loadActiveUniverse().catch(() => app.log.warn("Watchlist refresh failed"));
}, 15 * 60000);
autoSync.unref();
await app.listen({ host: "127.0.0.1", port: 4318 });
