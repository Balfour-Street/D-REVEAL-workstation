import { describe, expect, it } from "vitest";
import { BraveSearch } from "../src/index.js";

describe("BraveSearch", () => {
  it("parses the current LLM Context grounding and source metadata shape", async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("maximum_number_of_urls")).toBe("3");
      return new Response(
        JSON.stringify({
          grounding: {
            generic: [
              { url: "https://example.com/news", title: "Example news", snippets: ["Relevant evidence."] },
              { url: "https://example.com/news", title: "Duplicate", snippets: ["Duplicate evidence."] },
              { url: "https://example.com/two", title: "Second source", snippets: ["Second."] },
              { url: "https://example.com/three", title: "Third source", snippets: ["Third."] },
              { url: "https://example.com/four", title: "Fourth source", snippets: ["Must be capped."] }
            ]
          },
          sources: {
            "https://example.com/news": {
              title: "Example news",
              age: ["today", "2026-10-26", "0 days", "2026-10-26T09:00:00Z"]
            }
          }
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };

    const search = new BraveSearch({ apiKey: "test", fetch: fakeFetch });
    const result = await search.search({ query: "TEST stock", maxSources: 3 });

    expect(result.sources).toHaveLength(3);
    expect(result.sources[0]).toEqual({
      title: "Example news",
      url: "https://example.com/news",
      snippet: "Relevant evidence.",
      publishedAt: "2026-10-26T09:00:00Z"
    });
    expect(result.sources.map((source) => source.url)).toEqual([
      "https://example.com/news",
      "https://example.com/two",
      "https://example.com/three"
    ]);
    expect(result.context).toContain("Relevant evidence.");
  });
});
