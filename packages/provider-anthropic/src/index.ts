import type { LanguageModelAdapter, ModelRequest, ModelResponse } from "@dreveal/research";

export interface AnthropicProviderOptions {
  apiKey: string;
  model: string;
  fetch?: typeof globalThis.fetch;
}

export class AnthropicProvider implements LanguageModelAdapter {
  readonly id = "anthropic";
  readonly model: string;
  readonly capabilities = {
    tools: true,
    streaming: true,
    structuredOutput: true,
    nativeWebSearch: true
  } as const;
  readonly #apiKey: string;
  readonly #fetch: typeof globalThis.fetch;

  constructor(options: AnthropicProviderOptions) {
    this.#apiKey = options.apiKey;
    this.model = options.model;
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const thinkingControl = this.model.includes("claude-sonnet-5-5")
      ? { thinking: { type: "between_tools" }, output_config: { effort: "low" } }
      : this.model.includes("claude-sonnet-5")
        ? { thinking: { type: "disabled" }, output_config: { effort: "low" } }
        : {};
    const response = await this.#fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.#apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        system: request.system,
        max_tokens: request.maxOutputTokens ?? 2_500,
        ...thinkingControl,
        messages: [{ role: "user", content: request.prompt }]
      }),
      signal: AbortSignal.timeout(120_000)
    });
    const payload = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      stop_reason?: string | null;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    if (!response.ok) throw new Error(`Anthropic request failed (${response.status})`);
    return {
      text:
        payload.content
          ?.filter((part) => part.type === "text")
          .map((part) => part.text ?? "")
          .join("") ?? "",
      model: this.model,
      provider: this.id,
      ...(payload.stop_reason ? { finishReason: payload.stop_reason } : {}),
      ...(payload.usage
        ? {
            usage: {
              ...(typeof payload.usage.input_tokens === "number"
                ? { inputTokens: payload.usage.input_tokens }
                : {}),
              ...(typeof payload.usage.output_tokens === "number"
                ? { outputTokens: payload.usage.output_tokens }
                : {})
            }
          }
        : {})
    };
  }
}
