import type { SearchRequest, SearchResponse, SearchSource, WebSearchAdapter } from "@dreveal/research";

export interface BraveSearchOptions {
  apiKey: string;
  fetch?: typeof globalThis.fetch;
}

interface BraveGroundingResult {
  title?: string;
  url?: string;
  snippets?: string[];
}

interface BraveSourceMetadata {
  title?: string;
  description?: string;
  age?: string[];
}

export class BraveSearch implements WebSearchAdapter {
  readonly id = "brave";
  readonly #apiKey: string;
  readonly #fetch: typeof globalThis.fetch;

  constructor(options: BraveSearchOptions) {
    this.#apiKey = options.apiKey;
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async search(request: SearchRequest): Promise<SearchResponse> {
    const url = new URL("https://api.search.brave.com/res/v1/llm/context");
    url.searchParams.set("q", request.query);
    url.searchParams.set("count", String(request.maxSources ?? 10));
    url.searchParams.set("maximum_number_of_urls", String(request.maxSources ?? 10));
    url.searchParams.set("maximum_number_of_tokens", String(request.tokenBudget ?? 6_000));
    url.searchParams.set("enable_source_metadata", "true");
    url.searchParams.set("context_threshold_mode", "balanced");
    url.searchParams.set("safesearch", "moderate");
    if (request.freshness) url.searchParams.set("freshness", request.freshness);

    const response = await this.#fetch(url, {
      headers: {
        accept: "application/json",
        "x-subscription-token": this.#apiKey
      },
      signal: AbortSignal.timeout(30_000)
    });
    const payload = (await response.json()) as Record<string, unknown>;
    if (!response.ok) throw new Error(`Brave Search request failed (${response.status})`);

    const grounding =
      payload.grounding && typeof payload.grounding === "object"
        ? (payload.grounding as { generic?: unknown }).generic
        : undefined;
    const rawResults = Array.isArray(grounding) ? (grounding as BraveGroundingResult[]) : [];
    const sourceMetadata =
      payload.sources && typeof payload.sources === "object"
        ? (payload.sources as Record<string, BraveSourceMetadata>)
        : {};

    const maximumSources = request.maxSources ?? 10;
    const seenUrls = new Set<string>();
    const sources: SearchSource[] = rawResults
      .filter((result): result is BraveGroundingResult & { url: string } => Boolean(result.url))
      .filter((result) => {
        if (seenUrls.has(result.url)) return false;
        seenUrls.add(result.url);
        return true;
      })
      .map((result) => {
        const metadata = sourceMetadata[result.url] ?? {};
        const publishedAt = metadata.age?.[3] ?? metadata.age?.[1] ?? metadata.age?.[0];
        return {
          title: result.title ?? metadata.title ?? result.url,
          url: result.url,
          snippet: result.snippets?.join("\n") ?? metadata.description ?? "",
          ...(publishedAt ? { publishedAt } : {})
        };
      })
      .slice(0, maximumSources);

    const context = sources.map((source) => `${source.title}\n${source.url}\n${source.snippet}`).join("\n\n");

    return { query: request.query, context, sources };
  }
}
