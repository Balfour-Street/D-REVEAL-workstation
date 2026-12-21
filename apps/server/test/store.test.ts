import { expect, it } from "vitest";
import { WorkstationStore } from "../src/store.js";
it("persists snapshots and does not repeat alerts", () => {
  const store = new WorkstationStore(":memory:");
  store.watch("TEST", true);
  store.notify("1", "TEST", "first");
  store.notify("1", "TEST", "first");
  expect(store.watches()).toEqual(["TEST"]);
  expect(store.alerts()).toHaveLength(1);
  store.markRead();
  expect(store.alerts()[0]?.seen).toBe(1);
  store.put("test", [1]);
  expect(store.read("test")?.data).toEqual([1]);
  store.db.close();
});

it("retains previous filings and immutable study runs independently of the rolling snapshot", () => {
  const store = new WorkstationStore(":memory:");
  const t = {
    id: "1",
    ticker: "TEST",
    transactionDate: "2025-12-31",
    filingDate: "2026-01-01",
    insiderName: "Alex",
    companyName: "Example",
    country: "US",
    raw: {}
  };
  store.recordFilings([t]);
  store.recordFilings([{ ...t, role: "CFO" }]);
  store.recordFilings([]);
  expect(
    store.db
      .prepare("SELECT payload FROM filings")
      .all()
      .map((r) => JSON.parse(String(r.payload)).role)
  ).toEqual(["CFO"]);
  const saved = store.saveStudy(["TEST"], { rows: [1] });
  store.saveStudy(["TEST"], { rows: [2] });
  expect(store.studies()).toHaveLength(2);
  expect(store.study(saved.id)).toEqual(saved);
  store.db.close();
});
