import { request } from "../../api";
import { useState } from "react";
import type { InsiderTrade } from "@dreveal/core";
export interface Watch {
  tickers: string[];
  alerts: { id: string; ticker: string; label: string; created: string; seen: number }[];
}
export function WatchView({
  watch,
  active,
  onOpen,
  onChange
}: {
  watch: Watch;
  active: InsiderTrade[];
  onOpen: (ticker: string) => void;
  onChange: (w: Watch) => void;
}) {
  const [ticker, set] = useState(""),
    [error, fail] = useState("");
  async function update(symbol: string, enabled: boolean) {
    try {
      onChange(await request<Watch>("watch", { ticker: symbol, enabled }));
      set("");
      fail("");
    } catch {
      fail("Unable to update. Check the symbol and connection.");
    }
  }
  return (
    <section className="feature-page">
      <div className="eyebrow">LOCAL · WATCHLIST</div>
      <h1>Watchlist</h1>
      <p>
        New code P filings appear here after the first successful snapshot. Keep the local server running for
        15-minute checks.
      </p>
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          void update(ticker, true);
        }}
      >
        <label>
          Symbol
          <input required maxLength={20} value={ticker} onChange={(e) => set(e.target.value.toUpperCase())} />
        </label>
        <button>＋ Watch</button>
      </form>
      {error && <p>{error}</p>}
      {watch.tickers.map((t) => {
        const a = active.filter((i) => i.ticker === t);
        return (
          <div className="watch-row" key={t}>
            <b>{t}</b>
            <span>{a.length} current lots</span>
            <button className="refresh" disabled={!a.length} onClick={() => onOpen(t)}>
              Signal DNA
            </button>
            <button className="refresh" onClick={() => update(t, false)}>
              Remove
            </button>
          </div>
        );
      })}
      <h2>Filing alerts</h2>
      {!watch.alerts.length ? (
        <p>No new filings yet.</p>
      ) : (
        <button
          className="refresh"
          onClick={() =>
            request<Watch>("watch/seen", {})
              .then(onChange)
              .catch(() => fail("Unable to mark alerts read"))
          }
        >
          Mark all read
        </button>
      )}
      {watch.alerts.map((a) => (
        <p key={a.id}>
          <b className={a.seen ? "" : "gold"}>{a.ticker}</b> · {a.label}
        </p>
      ))}
    </section>
  );
}
