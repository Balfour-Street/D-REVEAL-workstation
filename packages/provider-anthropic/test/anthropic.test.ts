import { describe, expect, it } from "vitest";
import { AnthropicProvider } from "../src/index.js";

describe("AnthropicProvider", () => {
  it("uses the Sonnet 5.5 direct-response mode and exposes the finish reason", async () => {
    let requestBody: Record<string, unknown> = {};
    const fakeFetch: typeof fetch = async (_input, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          content: [{ type: "text", text: "Complete report." }],
          stop_reason: "end_turn",
          usage: { input_tokens: 100, output_tokens: 20 }
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };
    const provider = new AnthropicProvider({ apiKey: "test", model: "claude-sonnet-5-5", fetch: fakeFetch });

    const response = await provider.complete({ system: "System", prompt: "Prompt", maxOutputTokens: 6_000 });

    expect(requestBody.thinking).toEqual({ type: "between_tools" });
    expect(requestBody.output_config).toEqual({ effort: "low" });
    expect(response.finishReason).toBe("end_turn");
    expect(response.usage).toEqual({ inputTokens: 100, outputTokens: 20 });
  });
});
