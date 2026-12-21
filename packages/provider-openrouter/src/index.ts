import type { LanguageModelAdapter, ModelRequest, ModelResponse } from "@dreveal/research";

export interface OpenRouterProviderOptions {
  apiKey: string;
  model: string;
  fetch?: typeof globalThis.fetch;
}

export class OpenRouterProvider implements LanguageModelAdapter {
  readonly id = "openrouter";
  readonly model: string;
  readonly capabilities = {
    tools: true,
    streaming: true,
    structuredOutput: true,
    nativeWebSearch: false
  } as const;
  readonly #apiKey: string;
  readonly #fetch: typeof globalThis.fetch;

  constructor(options: OpenRouterProviderOptions) {
    this.#apiKey = options.apiKey;
    this.model = options.model;
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const response = await this.#fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.#apiKey}`,
        "content-type": "application/json",
        "x-title": "D-REVEAL Workstation"
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: request.maxOutputTokens ?? 2_500,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.prompt }
        ]
      }),
      signal: AbortSignal.timeout(120_000)
    });
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string | null }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    if (!response.ok) throw new Error(`OpenRouter request failed (${response.status})`);
    return {
      text: payload.choices?.[0]?.message?.content ?? "",
      model: this.model,
      provider: this.id,
      ...(payload.choices?.[0]?.finish_reason ? { finishReason: payload.choices[0].finish_reason } : {}),
      ...(payload.usage
        ? {
            usage: {
              ...(typeof payload.usage.prompt_tokens === "number"
                ? { inputTokens: payload.usage.prompt_tokens }
                : {}),
              ...(typeof payload.usage.completion_tokens === "number"
                ? { outputTokens: payload.usage.completion_tokens }
                : {})
            }
          }
        : {})
    };
  }
}
