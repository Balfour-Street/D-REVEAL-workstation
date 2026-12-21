import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { config as loadDotEnv } from "dotenv";

const workspaceRoot = resolve(fileURLToPath(new URL("../../../", import.meta.url)));
loadDotEnv({ path: resolve(workspaceRoot, ".env.local"), quiet: true });

const read = (name: string): string => process.env[name]?.trim() ?? "";

export interface RuntimeConfig {
  dReveal: { apiKey: string };
  brave: { apiKey: string };
  providers: {
    openai: { apiKey: string; model: string };
    anthropic: { apiKey: string; model: string };
    openrouter: { apiKey: string; model: string };
    ollama: { baseUrl: string; model: string };
  };
}

const configuredLocal = read("LOCAL");

export const runtimeConfig: RuntimeConfig = {
  dReveal: { apiKey: read("D_REVEAL_API_KEY") },
  brave: { apiKey: read("BRAVE_SEARCH_API_KEY") },
  providers: {
    openai: {
      apiKey: read("OPENAI"),
      model: read("OPENAI_MODEL")
    },
    anthropic: {
      apiKey: read("ANTHROPIC"),
      model: read("ANTHROPIC_MODEL")
    },
    openrouter: {
      apiKey: read("OPEN_ROUTER"),
      model: read("OPENROUTER_MODEL")
    },
    ollama: {
      baseUrl: configuredLocal.startsWith("http") ? configuredLocal : "http://127.0.0.1:11434/v1",
      model: read("LOCAL_MODEL") || "qwen3.5:4b"
    }
  }
};
