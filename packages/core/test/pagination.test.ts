import { describe, expect, it } from "vitest";
import { DRevealClient } from "../src/index.js";

const rawTrade = (id: string, ticker: string) => ({
  id,
  ticker,
  company_name: `${ticker} Corp`,
  country: "US",
  filing_date: "2026-10-20",
  transaction_date: "2026-10-19",
  insider_name: "Test Insider"
});

describe("DRevealClient cursor pagination", () => {
  it("loads every insider page and removes duplicate records", async () => {
    const requestedCursors: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      const url = new URL(String(input));
      const cursor = url.searchParams.get("cursor") ?? "first";
      requestedCursors.push(cursor);
      const payload =
        cursor === "first"
          ? { success: true, data: [rawTrade("one", "ONE")], meta: { next_cursor: "page-2" } }
          : {
              success: true,
              data: [rawTrade("one", "ONE"), rawTrade("two", "TWO")],
              meta: { next_cursor: null }
            };
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    };

    const client = new DRevealClient({ apiKey: "test", fetch: fakeFetch });
    const trades = await client.listAllInsiderTrades();

    expect(requestedCursors).toEqual(["first", "page-2"]);
    expect(trades.map((trade) => trade.ticker)).toEqual(["ONE", "TWO"]);
  });

  it("normalizes day-first D-REVEAL filing timestamps", async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: [{ ...rawTrade("one", "ONE"), filing_date: "13/10/2026 21:06:36" }],
          meta: { next_cursor: null }
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );

    const client = new DRevealClient({ apiKey: "test", fetch: fakeFetch });
    const [trade] = await client.listAllInsiderTrades();

    expect(trade?.filingDate).toBe("2026-10-13T21:06:36Z");
  });
});

describe("Congress directory pagination", () => {
  it("pages by name past zero-filing members and ranks the entire roster locally", async () => {
    const pages = [
      [
        { id: "a", full_name: "Adams", total_filings: 2 },
        { id: "b", full_name: "Baker", total_filings: 0 }
      ],
      [
        { id: "b", full_name: "Baker", total_filings: 0 },
        { id: "c", full_name: "Chen", total_filings: 0 }
      ],
      [{ id: "d", full_name: "Davis", total_filings: 15 }]
    ];
    const calls: string[] = [];
    const client = new DRevealClient({
      apiKey: "test",
      fetch: async (input) => {
        const q = new URL(String(input)).searchParams;
        expect(q.get("active")).toBe("true");
        expect(q.get("sort")).toBe("name");
        const cursor = q.get("cursor") ?? "0";
        calls.push(cursor);
        const i = Number(cursor);
        return Response.json({ data: pages[i], meta: { next_cursor: i < 2 ? String(i + 1) : null } });
      }
    });
    const records = await client.listAllPoliticians({ active: true, sort: "total_filings" });
    expect(calls).toEqual(["0", "1", "2"]);
    expect(records.map((m) => m.id)).toEqual(["d", "a", "b", "c"]);
    const byName = await client.listAllPoliticians({ active: true, sort: "name" });
    expect(byName.map((m) => m.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("still rejects a cursor cycle instead of claiming a partial roster is complete", async () => {
    let calls = 0;
    const client = new DRevealClient({
      apiKey: "test",
      fetch: async () => {
        const next = ++calls === 2 ? "second" : "first";
        return Response.json({ data: [{ id: next, full_name: next }], meta: { next_cursor: next } });
      }
    });
    await expect(client.listAllPoliticians({ active: true })).rejects.toThrow("Repeated D-REVEAL cursor");
    expect(calls).toBe(3);
  });
});
