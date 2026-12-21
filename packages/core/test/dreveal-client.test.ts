import { describe, expect, it } from "vitest";
import { DRevealClient } from "../src/index.js";

describe("DRevealClient congressional trade normalization", () => {
  it("keeps valid ticker disclosures when the response also contains non-ticker assets", async () => {
    const fetchMock = (async () =>
      new Response(
        JSON.stringify({
          data: [
            { id: "valid", ticker: "AAPL", transaction_type: "Purchase", transaction_date: "2026-10-20" },
            {
              id: "non-ticker",
              ticker: null,
              asset_name: "Nestle ADR",
              transaction_type: "Purchase",
              transaction_date: "2026-10-19"
            }
          ],
          meta: { next_cursor: null }
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as typeof fetch;

    const client = new DRevealClient({ apiKey: "test-key", fetch: fetchMock });
    const page = await client.listPoliticianTradesById(
      "test-member",
      {},
      {
        id: "test-member",
        fullName: "Test Member"
      }
    );

    expect(page.data).toHaveLength(1);
    expect(page.data[0]).toEqual(expect.objectContaining({ id: "valid", ticker: "AAPL" }));
  });
});

it("preserves role arrays and a human-readable label on the same purchase", async () => {
  const raw = {
    id: "1",
    ticker: "DEMO",
    role: ["CEO, Director", "10% Owner"],
    filing_date: "03/12/2026",
    transaction_date: "2026-12-01"
  };
  const client = new DRevealClient({ apiKey: "test", fetch: async () => Response.json({ data: [raw] }) });
  const page = await client.listInsiderTrades();
  expect(page.data).toMatchObject([
    { roles: raw.role, role: "CEO, Director · 10% Owner", filingDate: "2026-12-03" }
  ]);
});
