import { request } from "../../api";
import { useEffect, useState } from "react";
import { type compareStrategies, roleFilters } from "@dreveal/core";
const today = new Date().toISOString().slice(0, 10);
const initial = {
  benchmark: "SPY",
  from: new Date(Date.now() - 1095 * 86400000).toISOString().slice(0, 10),
  to: today,
  horizon: 28,
  gap: 30,
  minInsiders: 1,
  minMembers: 1,
  minValue: 0,
  role: "",
  costBps: 10,
  nonOverlap: true
};
type Input = typeof initial & { tickers: string[] };
type Study = ReturnType<typeof compareStrategies> & {
  id: string;
  created: string;
  missing: string[];
  input: Input;
  benchmarkAvailable: boolean;
};
const pct = (x: number | null) => (x === null ? "—" : x.toFixed(2) + "%");
export function StudyView({ ticker }: { ticker: string }) {
  const [symbols, setSymbols] = useState(ticker);
  const [settings, set] = useState(initial);
  const [study, show] = useState<Study | null>(null);
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [history, setHistory] = useState<{ id: string; created: string; symbols: string[] }[]>([]);
  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    request<typeof history>("studies", undefined, controller.signal)
      .then(setHistory)
      .catch(() => {
        if (!controller.signal.aborted) fail("Study archive unavailable");
      });
    return () => controller.abort();
  }, [busy]);
  async function restore(id: string) {
    if (!id) return;
    wait(true);
    fail("");
    try {
      const result = await request<Study>("studies/" + id);
      const { tickers, ...saved } = result.input;
      setSymbols(tickers.join(", "));
      set(saved);
      show(result);
    } catch {
      fail("Unable to open the saved study.");
    } finally {
      wait(false);
    }
  }
  async function run() {
    wait(true);
    fail("");
    show(null);
    try {
      show(
        await request<Study>("study", {
          ...settings,
          tickers: symbols
            .toUpperCase()
            .trim()
            .split(/[\s,]+/)
        })
      );
    } catch (e) {
      fail(String(e) + " Check tickers, dates, and access.");
    } finally {
      wait(false);
    }
  }
  const field = (key: Exclude<keyof typeof initial, "nonOverlap">, label: string, options?: string[]) => (
    <label>
      {label}
      {options ? (
        <select
          value={settings[key]}
          onChange={(e) =>
            set({
              ...settings,
              [key]: typeof settings[key] === "number" ? Number(e.target.value) : e.target.value
            })
          }
        >
          {options.map((x) => (
            <option key={x} value={x}>
              {x || "All"}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={typeof settings[key] === "number" ? "number" : "date"}
          required
          min={typeof settings[key] === "number" ? 0 : undefined}
          max={typeof settings[key] === "number" ? undefined : today}
          value={settings[key]}
          onChange={(e) =>
            set({
              ...settings,
              [key]: typeof settings[key] === "number" ? Number(e.target.value) : e.target.value
            })
          }
        />
      )}
    </label>
  );
  return (
    <section className="feature-page">
      <div className="eyebrow">D-REVEAL · EVENT STUDIES</div>
      <h1>Strategy lab</h1>
      <p>
        Compare disclosure events across a fixed sample. Each observation enters at the next close after the
        required reports and exits on or after the calendar horizon.
      </p>
      <div className="toolbar">
        <label>
          Local archive
          <select value={study?.id ?? ""} disabled={busy} onChange={(e) => void restore(e.target.value)}>
            <option value="" disabled>
              Reopen a comparison…
            </option>
            {history.map((h) => (
              <option key={h.id} value={h.id}>
                {new Date(h.created).toLocaleString()} · {h.symbols}
              </option>
            ))}
          </select>
        </label>
      </div>
      <form
        className="panel dossier"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <fieldset disabled={busy}>
          <div className="toolbar">
            <label>
              Tickers (up to 8)
              <input
                required
                placeholder="TEAM, DAL"
                value={symbols}
                onChange={(e) => setSymbols(e.target.value)}
              />
            </label>
            {field("from", "From")}
            {field("to", "Through")}
            {field("benchmark", "Benchmark", ["SPY", "QQQ"])}
            {field("horizon", "Horizon (days)", ["7", "14", "28", "90"])}
            {field("costBps", "Round trip (bp)")}
          </div>
          <div className="toolbar">
            {field("gap", "Max gap (days)")}
            {field("role", "Custom role", ["", ...Object.keys(roleFilters)])}
            {field("minValue", "Min lot ($)")}
            {field("minInsiders", "Min insiders")}
            {field("minMembers", "Min members")}
          </div>
          <label>
            <input
              type="checkbox"
              checked={settings.nonOverlap}
              onChange={(e) => set({ ...settings, nonOverlap: e.target.checked })}
            />{" "}
            Exclude overlapping windows within each ticker and strategy
          </label>
          <button className="primary-action">
            {busy ? "Checking disclosure history…" : "Run comparison →"}
          </button>
        </fieldset>
      </form>
      <p>
        Executive includes CEOs and CFOs. Cluster requires two insiders within two calendar days of the anchor
        purchase. Dual pairs an insider with a reported congressional stock purchase inside the gap. Custom
        adds your role, lot and participant filters.
      </p>
      {error && <div className="feature-error">{error}</div>}
      {study && (
        <>
          <h2>
            {study.input.tickers.join(" · ")} / {study.input.horizon} days
          </h2>
          <p>
            Saved {new Date(study.created).toLocaleString()} · {study.input.from} – {study.input.to} ·{" "}
            {study.input.costBps} bp cost · {study.input.nonOverlap ? "no overlap" : "distinct windows"} · Max
            gap {study.input.gap}d · {study.input.role || "All roles"} · From ${study.input.minValue} USD ·{" "}
            {study.input.minInsiders} insiders / {study.input.minMembers} members
          </p>
          {study.missing.length > 0 && (
            <p role="alert">Excluded due to missing coverage or API errors · {study.missing.join(", ")}</p>
          )}
          {!study.benchmarkAvailable && <p>Benchmark unavailable</p>}
          <div className="table-scroll">
            <table className="desk-table">
              <thead>
                <tr>
                  <th>Strategy</th>
                  <th>Windows</th>
                  <th>Positive</th>
                  <th>Mean</th>
                  <th>Median</th>
                  <th>Median vs {study.input.benchmark}</th>
                  <th>Pairs</th>
                </tr>
              </thead>
              <tbody>
                {study.rows.map((r) => (
                  <tr key={r.strategy}>
                    <td>{r.strategy}</td>
                    <td>{r.count}</td>
                    <td>{pct(r.positiveRate === null ? null : r.positiveRate * 100)}</td>
                    <td>{pct(r.mean)}</td>
                    <td>{pct(r.median)}</td>
                    <td>{r.excess.median === null ? "—" : r.excess.median.toFixed(2) + " pp"}</td>
                    <td>{r.excess.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {study.coverage.map((c) => (
            <p key={c.ticker}>
              {c.ticker} · {c.first} – {c.last} · {c.missingReports} missing or invalid reports ·{" "}
              {c.excludedAssets} other or unidentified instruments excluded
            </p>
          ))}
          <details>
            <summary>Inspect included windows ({study.audit.length})</summary>
            <div className="table-scroll">
              <table className="desk-table">
                <thead>
                  <tr>
                    <th>Strategy</th>
                    <th>Stock</th>
                    <th>Disclosure</th>
                    <th>Entry</th>
                    <th>Exit</th>
                    <th>Gross</th>
                    <th>Benchmark</th>
                  </tr>
                </thead>
                <tbody>
                  {study.audit.map((a, i) => (
                    <tr key={i}>
                      <td>{a.strategy}</td>
                      <td>{a.ticker}</td>
                      <td>{a.knownOn}</td>
                      <td>{a.outcome.startDate}</td>
                      <td>{a.outcome.endDate}</td>
                      <td>{pct(a.outcome.returnPercent)}</td>
                      <td>{pct(a.outcome.benchmarkPercent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p>
            Descriptive sample of completed windows. Selected symbols, revised filings, short histories,
            settlement delays and missing reports can bias results. Returns use daily closes and a fixed cost.
            The comparison describes past events in the selected sample.
          </p>
        </>
      )}
    </section>
  );
}
