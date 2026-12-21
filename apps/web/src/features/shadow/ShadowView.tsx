import { request } from "../../api";
import { useEffect, useState } from "react";
import type { ShadowSignal } from "@dreveal/core";
export function ShadowView() {
  const [market, setMarket] = useState(""),
    [symbol, apply] = useState(""),
    [severity, setSeverity] = useState("");
  const [rows, setRows] = useState<ShadowSignal[]>([]),
    [cursor, next] = useState(""),
    [more, setMore] = useState("");
  const [error, fail] = useState(""),
    [busy, wait] = useState(true);
  useEffect(() => {
    const c = new AbortController();
    wait(true);
    fail("");
    const params = new URLSearchParams({ market: symbol, severity, cursor });
    request<{ data: ShadowSignal[]; nextCursor: string | null }>("shadow?" + params, undefined, c.signal)
      .then((p) => {
        if (!c.signal.aborted) {
          setRows((r) => (cursor ? [...r, ...p.data] : p.data));
          setMore(p.nextCursor ?? "");
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) fail(String(e));
      })
      .finally(() => {
        if (!c.signal.aborted) wait(false);
      });
    return () => c.abort();
  }, [symbol, severity, cursor]);
  return (
    <section className="feature-page">
      <div className="eyebrow">D-REVEAL · FUTURES POSITIONING</div>
      <h1>Shadow Flow</h1>
      <p>
        Review cross-market events alongside your research. Futures symbols and equity tickers are separate
        instruments. A shared symbol alone does not establish a link.
      </p>
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          if (symbol !== market || cursor) {
            setRows([]);
            next("");
            apply(market);
          }
        }}
      >
        <label>
          Market code
          <input
            placeholder="e.g. CL"
            value={market}
            onChange={(e) => setMarket(e.target.value.trim().toUpperCase())}
          />
        </label>
        <label>
          Severity
          <select
            value={severity}
            onChange={(e) => {
              setRows([]);
              next("");
              setSeverity(e.target.value);
            }}
          >
            <option value="">All</option>
            {["notable", "significant", "extreme"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button>Apply market</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <div className="table-scroll">
        <table className="desk-table">
          <thead>
            <tr>
              <th>Report</th>
              <th>Market</th>
              <th>Severity</th>
              <th>Event</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{s.report_date}</td>
                <td>
                  {s.market?.display_name} · {s.market?.display_ticker}
                </td>
                <td className={s.severity === "extreme" ? "gold" : ""}>{s.severity}</td>
                <td>{s.headline || s.anomaly_type}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {busy ? (
        <p>Retrieving signals…</p>
      ) : more ? (
        <button className="refresh" onClick={() => next(more)}>
          Load more
        </button>
      ) : !rows.length && !error ? (
        <p>No market signals matched.</p>
      ) : null}
    </section>
  );
}
