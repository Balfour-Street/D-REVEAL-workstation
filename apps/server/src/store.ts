import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import type { InvestigationResult } from "@dreveal/research";
import type { InsiderTrade } from "@dreveal/core";
export class WorkstationStore {
  readonly db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, ticker TEXT, question TEXT, provider TEXT, created TEXT, parent TEXT, payload TEXT);
 CREATE TABLE IF NOT EXISTS snapshots(key TEXT PRIMARY KEY, updated INTEGER, payload TEXT);
 CREATE TABLE IF NOT EXISTS watches(ticker TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS filings(id TEXT PRIMARY KEY,ticker TEXT, filed TEXT, first_seen TEXT, payload TEXT);
 CREATE INDEX IF NOT EXISTS filings_by_symbol ON filings(ticker,filed);
 CREATE TABLE IF NOT EXISTS studies(id TEXT PRIMARY KEY, created TEXT, symbols TEXT, payload TEXT);
 CREATE TABLE IF NOT EXISTS alerts(id TEXT PRIMARY KEY,ticker TEXT, created TEXT, label TEXT, seen INTEGER DEFAULT 0);
 `);
  }
  recordFilings(trades: InsiderTrade[]) {
    const statement = this.db.prepare(
      "INSERT INTO filings VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET ticker=excluded.ticker,filed=excluded.filed,payload=excluded.payload WHERE filings.payload<>excluded.payload"
    );
    const now = new Date().toISOString();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const { raw, ...trade } of trades)
        statement.run(trade.id, trade.ticker, trade.filingDate, now, JSON.stringify(trade));
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  saveStudy<T extends object>(tickers: string[], result: T) {
    const id = randomUUID(),
      created = new Date().toISOString();
    const saved = { ...result, id, created };
    this.db
      .prepare("INSERT INTO studies VALUES(?,?,?,?)")
      .run(id, created, tickers.join(", "), JSON.stringify(saved));
    return saved;
  }
  studies() {
    return this.db.prepare("SELECT id,created,symbols FROM studies ORDER BY created DESC").all();
  }
  study(id: string): unknown {
    const row = this.db.prepare("SELECT payload FROM studies WHERE id=?").get(id);
    return row ? JSON.parse(String(row.payload)) : null;
  }
  save(result: InvestigationResult, parent?: string) {
    const id = randomUUID(),
      created = new Date().toISOString();
    const saved = { ...result, id, created, parent: parent ?? null };
    this.db
      .prepare("INSERT INTO reports VALUES(?,?,?,?,?,?,?)")
      .run(
        id,
        result.ticker,
        result.question,
        result.provider,
        created,
        parent ?? null,
        JSON.stringify(saved)
      );
    return saved;
  }
  reports() {
    return this.db
      .prepare("SELECT id,ticker,question,provider,created,parent FROM reports ORDER BY created DESC")
      .all();
  }
  report(id: string) {
    const row = this.db.prepare("SELECT payload FROM reports WHERE id=?").get(id);
    return row
      ? (JSON.parse(String(row.payload)) as InvestigationResult & { id: string; created: string })
      : null;
  }
  read<T>(key: string) {
    const row = this.db.prepare("SELECT updated,payload FROM snapshots WHERE key=?").get(key);
    return row ? { updated: Number(row.updated), data: JSON.parse(String(row.payload)) as T } : null;
  }
  put(key: string, payload: unknown) {
    this.db
      .prepare("INSERT OR REPLACE INTO snapshots VALUES(?,?,?)")
      .run(key, Date.now(), JSON.stringify(payload));
  }
  watches() {
    return this.db
      .prepare("SELECT ticker FROM watches ORDER BY ticker")
      .all()
      .map((w) => String(w.ticker));
  }
  watch(ticker: string, enabled: boolean) {
    this.db
      .prepare(enabled ? "INSERT OR IGNORE INTO watches VALUES (?)" : "DELETE FROM watches WHERE ticker=?")
      .run(ticker);
  }
  notify(id: string, ticker: string, label: string) {
    this.db
      .prepare("INSERT OR IGNORE INTO alerts(id,ticker,created,label) VALUES(?,?,?,?)")
      .run(id, ticker, new Date().toISOString(), label);
  }
  alerts() {
    return this.db.prepare("SELECT * FROM alerts ORDER BY created DESC LIMIT 100").all();
  }
  markRead() {
    this.db.exec("UPDATE alerts SET seen=1");
  }
}
