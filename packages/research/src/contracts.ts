export interface ProviderCapability {
  tools: boolean;
  streaming: boolean;
  structuredOutput: boolean;
  nativeWebSearch: boolean;
}

export interface ModelRequest {
  system: string;
  prompt: string;
  maxOutputTokens?: number;
}

export interface ModelResponse {
  text: string;
  model: string;
  provider: string;
  finishReason?: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

export interface LanguageModelAdapter {
  readonly id: string;
  readonly model: string;
  readonly capabilities: ProviderCapability;
  complete(request: ModelRequest): Promise<ModelResponse>;
}

export interface SearchSource {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
}

export interface SearchRequest {
  query: string;
  freshness?: "pd" | "pw" | "pm" | "py";
  maxSources?: number;
  tokenBudget?: number;
}

export interface SearchResponse {
  query: string;
  context: string;
  sources: SearchSource[];
}

export interface WebSearchAdapter {
  readonly id: string;
  search(request: SearchRequest): Promise<SearchResponse>;
}
