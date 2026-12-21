import { DRevealClient } from "@dreveal/core";
import { AnthropicProvider } from "@dreveal/provider-anthropic";
import { OllamaProvider } from "@dreveal/provider-ollama";
import { OpenAiProvider } from "@dreveal/provider-openai";
import { OpenRouterProvider } from "@dreveal/provider-openrouter";
import type { LanguageModelAdapter } from "@dreveal/research";
import { BraveSearch } from "@dreveal/search-brave";
import { runtimeConfig } from "./config.js";

export const dReveal = new DRevealClient({ apiKey: runtimeConfig.dReveal.apiKey });

export const search = runtimeConfig.brave.apiKey
  ? new BraveSearch({ apiKey: runtimeConfig.brave.apiKey })
  : undefined;

export const providers = new Map<string, LanguageModelAdapter>();

if (runtimeConfig.providers.openai.apiKey && runtimeConfig.providers.openai.model) {
  providers.set(
    "openai",
    new OpenAiProvider({
      apiKey: runtimeConfig.providers.openai.apiKey,
      model: runtimeConfig.providers.openai.model
    })
  );
}

if (runtimeConfig.providers.anthropic.apiKey && runtimeConfig.providers.anthropic.model) {
  providers.set(
    "anthropic",
    new AnthropicProvider({
      apiKey: runtimeConfig.providers.anthropic.apiKey,
      model: runtimeConfig.providers.anthropic.model
    })
  );
}

if (runtimeConfig.providers.openrouter.apiKey && runtimeConfig.providers.openrouter.model) {
  providers.set(
    "openrouter",
    new OpenRouterProvider({
      apiKey: runtimeConfig.providers.openrouter.apiKey,
      model: runtimeConfig.providers.openrouter.model
    })
  );
}

providers.set(
  "ollama",
  new OllamaProvider({
    baseUrl: runtimeConfig.providers.ollama.baseUrl,
    model: runtimeConfig.providers.ollama.model
  })
);
