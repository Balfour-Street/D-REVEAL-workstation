import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  compareStrategies,
  consolidateInsiderTrades,
  onlyOpenMarketPurchases,
  type DRevealClient,
  type StudyData
} from "@dreveal/core";
import type { WorkstationStore } from "./store.js";
const symbol = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9.^-]{0,19}$/);
const date = z.iso.date();
const study = z
  .object({
    tickers: z.array(symbol).min(1).max(8),
    benchmark: symbol,
    horizon: z.union([z.literal(7), z.literal(14), z.literal(28), z.literal(90)]),
    gap: z.number().int().min(0).max(365),
    costBps: z.number().min(0).max(1000),
    from: date,
    to: date,
    role: z.enum(["", "CEO", "CFO", "Director", "Owner"]),
    minValue: z.number().nonnegative(),
    minInsiders: z.number().int().positive().max(50),
    minMembers: z.number().int().positive().max(50),
    nonOverlap: z.boolean()
  })
  .refine((x) => x.from <= x.to && x.to <= new Date().toISOString().slice(0, 10));
export function registerWorkspace(app: FastifyInstance, store: WorkstationStore, client: DRevealClient) {
  const watch = () => ({ tickers: store.watches(), alerts: store.alerts() });
  app.get("/api/watch", async () => watch());
  app.post("/api/watch", async (request) => {
    const { ticker, enabled } = z.object({ ticker: symbol, enabled: z.boolean() }).parse(request.body);
    store.watch(ticker, enabled);
    return watch();
  });
  app.post("/api/watch/seen", async () => {
    store.markRead();
    return watch();
  });
  app.get("/api/shadow", async (request) => {
    const filters = z
      .object({
        market: z.string().max(40).optional(),
        category: z.string().max(40).optional(),
        severity: z.string().max(25).optional(),
        cursor: z.string().max(1024).optional()
      })
      .parse(request.query);
    return client.shadow(filters);
  });
  app.get("/api/studies", async () => store.studies());
  app.get("/api/studies/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    return store.study(id) ?? reply.code(404).send({ error: "Study not found" });
  });
  app.post("/api/study", async (request) => {
    const input = study.parse(request.body);
    const tickers = [...new Set(input.tickers)];
    const benchmark = await client.getStockHistory(input.benchmark).catch(() => []);
    const records: StudyData[] = [];
    const missing: string[] = [];
    for (const ticker of tickers) {
      const key = "study:" + ticker;
      const cache = store.read<StudyData>(key);
      if (cache && Date.now() - cache.updated < 3600000) {
        records.push(cache.data);
        continue;
      }
      try {
        const candles = await client.getStockHistory(ticker);
        if (!candles.length) {
          missing.push(ticker);
          continue;
        }
        const from = candles[0]!.date;
        const insiders = consolidateInsiderTrades(
          onlyOpenMarketPurchases(
            await client.listAllInsiderTrades({ ticker, transaction: "P", from })
          ).filter((t) => t.ticker.toUpperCase() === ticker)
        ).trades;
        const congress = await client.listAllPoliticianTradesByTicker(ticker, { type: "P" });
        const record = {
          ticker,
          insiders,
          congress: congress.filter((t) => t.ticker.toUpperCase() === ticker),
          candles
        };
        store.put(key, record);
        records.push(record);
      } catch {
        missing.push(ticker);
      }
    }
    const result = {
      ...compareStrategies(records, benchmark, input),
      input,
      missing,
      benchmarkAvailable: Boolean(benchmark.length)
    };
    return store.saveStudy(tickers, result);
  });
}
