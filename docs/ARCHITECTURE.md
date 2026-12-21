# Architecture

[Setup](../README.md) · [Research methods](METHODS.md)

The workstation is an npm workspace. The API client and calculations are shared TypeScript modules. Only the local Fastify process constructs authenticated clients.

```text
React + Vite (127.0.0.1:4317)
    │ /api
    ▼
Fastify (127.0.0.1:4318)
    ├── core ────────────── D-REVEAL API
    ├── store ───────────── local SQLite
    └── research
        ├── search-brave ── optional web context
        └── provider-* ──── selected model
```

## Module boundaries

| Path                                              | Responsibility                                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [packages/core](../packages/core/src/)            | D-REVEAL client, normalized records, pagination, coverage, event studies and convergence |
| [packages/research](../packages/research/src/)    | Evidence retrieval, model contracts, prompts and reference checks                        |
| `packages/provider-*` and `packages/search-brave` | Translate requests to individual provider protocols                                      |
| [apps/server](../apps/server/src/)                | Configuration, adapter registration, API routes, storage and refresh                     |
| [apps/web](../apps/web/src/features/)             | React views, local API interactions and display of shared calculations                   |

The core never imports the server, browser, database, search or model packages. D-REVEAL is required for transaction facts and prices. Models receive calculated results and supporting records. Model output never enters signal calculations.

## Refresh and storage

The client deduplicates paginated records by ID, detects repeated cursors, paces requests and retries transient errors. The 175-request per minute budget applies per server process. Other software sharing a key uses the same upstream allowance.

A successful radar refresh starts with the full window. For two hours, subsequent requests reread the latest two days and retain the older in-window records. The next refresh after that interval reconciles the full window. Concurrent radar requests share an in-flight lookup. The server checks watched symbols every 15 minutes. Congress profiles load on selection. Stock history and study inputs can be cached for one hour.

[WorkstationStore](../apps/server/src/store.ts) uses SQLite in WAL mode. The `snapshots` table holds replaceable data. The `filings` table retains normalized filings observed on the radar, indexed by ticker and filing date. Corrections update a record while preserving its first local observation. Studies query the available API history independently, so a fresh installation can run them. The `studies` and `reports` tables retain separate saved results. Alerts use filing IDs for deduplication. No background service runs when the server stops.

## Extending a provider

1. Implement `LanguageModelAdapter` or `WebSearchAdapter` from [contracts.ts](../packages/research/src/contracts.ts) in a separate package. Inject fetch for tests.
2. Add configuration in [config.ts](../apps/server/src/config.ts) and register the adapter in [composition.ts](../apps/server/src/composition.ts). Update the provider allowlist in the investigation route and `.env.example`.
3. Return only configuration state, model names and capabilities through health. Never expose credentials in responses, model prompts, errors or logs.
4. Test with synthetic responses. Run the checks in the README before opening a pull request.
