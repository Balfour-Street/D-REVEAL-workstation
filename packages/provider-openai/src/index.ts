import type { LanguageModelAdapter, ModelRequest, ModelResponse } from "@dreveal/research";

export interface OpenAiProviderOptions {
  apiKey: string;
  model: string;
  fetch?: typeof globalThis.fetch;
}

export class OpenAiProvider implements LanguageModelAdapter {
  readonly id = "openai";
  readonly model: string;
  readonly capabilities = {
    tools: true,
    streaming: true,
    structuredOutput: true,
    nativeWebSearch: true
  } as const;
  readonly #apiKey: string;
  readonly #fetch: typeof globalThis.fetch;

  constructor(options: OpenAiProviderOptions) {
    this.#apiKey = options.apiKey;
    this.model = options.model;
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const response = await this.#fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.#apiKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        instructions: request.system,
        input: request.prompt,
        max_output_tokens: request.maxOutputTokens ?? 2_500
      }),
      signal: AbortSignal.timeout(120_000)
    });
    const payload = (await response.json()) as Record<string, unknown>;
    if (!response.ok) throw new Error(`OpenAI request failed (${response.status})`);
    const text = typeof payload.output_text === "string" ? payload.output_text : extractText(payload.output);
    const incomplete =
      payload.incomplete_details && typeof payload.incomplete_details === "object"
        ? (payload.incomplete_details as { reason?: unknown }).reason
        : undefined;
    const usage =
      payload.usage && typeof payload.usage === "object"
        ? (payload.usage as { input_tokens?: number; output_tokens?: number })
        : undefined;
    return {
      text,
      model: this.model,
      provider: this.id,
      ...(typeof incomplete === "string"
        ? { finishReason: incomplete }
        : typeof payload.status === "string"
          ? { finishReason: payload.status }
          : {}),
      ...(usage
        ? {
            usage: {
              ...(typeof usage.input_tokens === "number" ? { inputTokens: usage.input_tokens } : {}),
              ...(typeof usage.output_tokens === "number" ? { outputTokens: usage.output_tokens } : {})
            }
          }
        : {})
    };
  }
}

function extractText(output: unknown): string {
  if (!Array.isArray(output)) return "";
  return output
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const content = (item as { content?: unknown }).content;
      return Array.isArray(content) ? content : [];
    })
    .map((part) =>
      part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
        ? String((part as { text: string }).text)
        : ""
    )
    .join("");
}
