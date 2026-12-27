<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/D-REVEAL.png">
    <img src="./assets/D-REVEAL.svg" width="340" alt="D-REVEAL">
  </picture>
</p>

<p align="center">
  By <a href="https://balfourstreet.com/">Balfour Street</a> · Windows · Linux · macOS
</p>

# D-REVEAL-workstation

**Follow an insider purchase from the filing to congressional disclosures, price history and a saved research report.**

[Screenshots](#screenshots) · [Quick start](#quick-start) · [Research workflow](#research-workflow) · [Methods](docs/METHODS.md) · [Architecture](docs/ARCHITECTURE.md) · [MIT license](LICENSE)

[![Live radar with the 35-day insider purchase network and a selected $101.6K Eaton purchase](docs/screenshots/live-radar.jpg)](docs/screenshots/live-radar.jpg)

The **Live radar** shows recent insider purchases. Select a purchase to see who bought shares, how much they spent and when the filing became public. [D-REVEAL](https://www.dreveal.io/) supplies the disclosures, company data, daily prices and futures signals. The workstation calculates returns locally. An optional model can help investigate the evidence.

> **Access required** — The code is free under MIT. You need your own paid D-REVEAL API subscription and key to use the workstation. Check the [API documentation](https://www.dreveal.io/connectors/api/v1/docs) for current access, terms and limits. The app uses the API directly. No MCP configuration or AI subscription is required for the dashboards.

Explore the source dashboards at [D-Insider](https://www.dreveal.io/d-insider), [Politicians Tracker](https://www.dreveal.io/d-politicians-tracker) and [Shadow Flow](https://www.dreveal.io/d-shadow-flow).

## Screenshots

In the Eaton (ETN) example above, the insider and congressional purchases happened **13 days apart**. Their disclosures were only **5 days apart**. Open any screenshot at full size to follow the dates through the workstation.

| Convergence                                                                                                                                                                               | Congress                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Eaton selected in the trade gap ranking, with the insider and congressional disclosure dates in the detail panel](docs/screenshots/convergence.jpg)](docs/screenshots/convergence.jpg) | [![Congress directory and David J. Taylor’s disclosure history with ETN highlighted](docs/screenshots/congress.jpg)](docs/screenshots/congress.jpg) |
| Compare the two trade dates with the dates each purchase became public.                                                                                                                   | Open the member’s profile to check other reported purchases and sales in the same stock.                                                            |

| Signal DNA                                                                                                                                                              | Shadow Flow                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Eaton’s three-month candlestick chart with filing markers, daily volume and historical reactions](docs/screenshots/signal-dna.jpg)](docs/screenshots/signal-dna.jpg) | [![Futures positioning reports for natural gas, metals and other markets with severity filters](docs/screenshots/shadow-flow.jpg)](docs/screenshots/shadow-flow.jpg) |
| Locate the selected filing on the price chart and compare past 28-day returns with SPY.                                                                                 | Explore futures positioning separately by market, report date and event severity.                                                                                    |

_Captured from the local workstation on December 21, 2026. The figures reflect the data available at capture time._

## Quick start

Install [Node.js](https://nodejs.org/) with npm. Use Node 24 or a compatible release from 22.13 onward. The local database uses the built-in `node:sqlite` module.

Download the source, extract it and open a terminal in the folder containing `package.json`. Run the following once.

**Windows PowerShell**

```powershell
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
notepad .env.local
```

**macOS or Linux**

```sh
npm ci
test -f .env.local || cp .env.example .env.local
nano .env.local
```

Enter your key in `.env.local`, save and close the editor.

```dotenv
D_REVEAL_API_KEY=replace_with_your_own_key
```

Start the workstation from the same directory.

```sh
npm start
```

If PowerShell blocks npm scripts, run `npm.cmd start`. Open [127.0.0.1:4317](http://127.0.0.1:4317/) if the browser does not open automatically. The local API uses port `4318`. Keep the terminal open while working. Press **Ctrl+C** to stop both processes.

**Expected result** — Live radar opens with recent qualifying purchases and a last-update time. Select a row to inspect one lot. The first Congress or Convergence request may take longer while the server reads multiple API pages. A successful connection can still return an empty result for a particular filter.

## Research workflow

| View             | What to do                                                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Live radar**   | Scan the rolling 35-day filing window. Filter by ticker, country, minimum value or clusters. Select an individual lot.                                    |
| **Convergence**  | Rank by trade gap, value, filing date or member count. Narrow by role, party, chamber or instrument. Inspect both dates and any later sale by the member. |
| **Congress**     | Open a member profile for disclosure history. Check which tickers also appear on the radar.                                                               |
| **Signal DNA**   | Compare daily closes or OHLC candles with volume and filing markers. Review individual outcomes and matched SPY performance.                              |
| **Investigator** | Ask a question, check the evidence IDs, follow up on a saved report, or compare two configured providers. Export Markdown or choose Print / Save PDF.     |
| **Strategy lab** | Compare six rules on up to eight tickers, adjust costs, inspect entry and exit dates, then reopen the saved run later.                                    |
| **Shadow Flow**  | Review futures positioning by market and severity. A futures code alone cannot establish an equity connection.                                            |
| **Watchlist**    | Save symbols and review new filing alerts while the server runs. The first successful refresh sets the baseline.                                          |

### Try a first investigation

1. Choose a ticker in **Convergence** with a short trade gap. Check the member, instrument, transaction dates and disclosure dates.
2. Open **Inspect selected lot**. Compare the number of completed 28-day windows with the total number of lots. Check the price coverage dates.
3. In **Strategy lab**, compare Insider and Dual with the same ticker, date range, cost and benchmark. Expand the included windows to audit the calculation.
4. Optionally ask Investigator “Which purchases were public by the later disclosure date, and what evidence weakens the case for a common catalyst?” Expand each cited record before drawing a conclusion.

## Optional research providers

Set only the variables you need in `.env.local`. Restart the server after edits.

| Service                           | Key or endpoint                   | Model setting        |
| --------------------------------- | --------------------------------- | -------------------- |
| Ollama or compatible local server | `LOCAL=http://127.0.0.1:11434/v1` | `LOCAL_MODEL`        |
| OpenAI                            | `OPENAI`                          | `OPENAI_MODEL`       |
| Anthropic                         | `ANTHROPIC`                       | `ANTHROPIC_MODEL`    |
| OpenRouter                        | `OPEN_ROUTER`                     | `OPENROUTER_MODEL`   |
| Brave Search                      | `BRAVE_SEARCH_API_KEY`            | Optional web context |

For Ollama, start the service, run `ollama list` and copy the exact name of an installed model into `LOCAL_MODEL`. The local option appears even if the service is offline. Cloud providers appear when both their key and model ID are set. Choose an ID available to your account.

**Before running a report** — The selected provider receives your question, relevant records and any prior context. A second provider runs a second investigation and may incur separate charges. Web context is off by default. Enabling it sends search terms including the ticker, company and question to Brave, with up to two searches per report. Check your data terms before sharing evidence with external providers.

## Local data and privacy

- The local server reads `.env.local`. Keep keys out of commits, screenshots and issue reports.
- The default database is `.local/workstation.sqlite`. It contains watchlists, alerts, filing history, cached data, studies and reports in plain text. To back it up, stop the app and copy the whole `.local` directory. Set `WORKSTATION_DATA_DIR` to a private directory outside the source tree to relocate it.
- Run on a trusted machine. The local API has no user accounts. Keep both ports on loopback. Do not expose the development server to a network.
- The radar checks every 15 minutes. Its server cache lasts five minutes. Watchlist checks continue while the server is running. Upstream publication times determine when new records become available.

## Troubleshooting

| Symptom                                 | Check                                                                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Startup fails or SQLite is missing      | Run `node --version`, upgrade if needed and run `npm ci`. Some Node versions print an experimental SQLite warning.       |
| Missing key, 401 or 403                 | Check the root `.env.local`, API subscription and key, then restart. Health reports configuration only.                  |
| Address already in use                  | Stop an older workstation instance using ports 4317 or 4318.                                                             |
| Partial coverage or missing filing link | Review the warning, retry later or open the source dashboard. Failed queries stay distinct from confirmed empty results. |
| No completed windows                    | Check the date range, disclosure dates, listing history and study horizon.                                               |
| Local investigation fails               | Confirm that the server is running, the model is installed and its context window can hold the evidence.                 |

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run format:check
```

The tests use fixtures and require no API keys. See the [architecture guide](docs/ARCHITECTURE.md) to add an adapter and [research methods](docs/METHODS.md) for calculations and limitations. Please include a synthetic regression test with changes to normalization or analytics. Never include customer data or real credentials in a pull request.

## License and scope

[MIT](LICENSE) © 2026 Balfour-Street. The license covers this project's code. D-REVEAL access, data, trademarks and third-party services remain subject to their respective terms. This is an independent project.

For research and education. Disclosures may be delayed or amended. Overlap alone cannot establish coordination, a current position or future performance. Verify material claims against the original records.
