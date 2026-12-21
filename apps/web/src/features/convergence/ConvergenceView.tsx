import { useState, useMemo, useEffect } from "react";
import {
  buildConvergenceSignals,
  day,
  daysBetween,
  matchesRole,
  roleFilters,
  type InsiderTrade as Trade,
  type PoliticianTrade
} from "@dreveal/core";
interface Payload {
  insiders: Trade[];
  history: PoliticianTrade[];
  failed: string[];
}
const money = (v: number) =>
  Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1
  }).format(v);
const defaults = {
  q: "",
  role: "",
  party: "",
  chamber: "",
  proximity: "",
  people: "",
  members: "",
  min: "",
  sale: "",
  sort: "Closest trades",
  stock: ""
};
export function ConvergenceView({
  activeId,
  refresh,
  onSelect,
  onOpenSignal,
  onOpenCongress
}: {
  activeId: string | undefined;
  refresh: number;
  onSelect: (trade: Trade) => void;
  onOpenSignal: (trade: Trade) => void;
  onOpenCongress: (id: string) => void;
}) {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [filters, set] = useState(defaults);
  const [picked, pick] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/dreveal/convergence?view=inputs", { signal: c.signal })
      .then(async (r) => {
        const x = await r.json();
        if (!r.ok) throw Error(x.error);
        return x;
      })
      .then((x) => {
        setPayload(x);
        setError("");
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [refresh]);
  const rows = useMemo(() => {
    if (!payload) return [];
    const { role, q, party, chamber, people, members, min, proximity, sale, sort, stock } = filters;
    const insiders = payload.insiders.filter(
      (i) => matchesRole(i, role) && (i.totalValue ?? 0) >= Number(min)
    );
    const congress = payload.history.filter(
      (p) =>
        (!party || p.politician.party === party) &&
        (!chamber || p.politician.chamber === chamber) &&
        (!stock || /^(st|stock|stocks|common stock)$/i.test(p.assetType ?? ""))
    );
    const data = buildConvergenceSignals(insiders, congress, new Set(payload.failed)).filter(
      (s) =>
        [s.ticker, s.companyName, ...s.insiderNames, ...s.politicianNames]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()) &&
        (!proximity || s.proximity === proximity) &&
        s.insiderCount >= Number(people) &&
        s.memberCount >= Number(members) &&
        (!(party || chamber || stock) || s.closest) &&
        (!sale || s.closest?.laterSale)
    );
    if (sort === "Purchase value") data.sort((a, b) => b.insiderValue - a.insiderValue);
    if (sort === "Newest filing")
      data.sort((a, b) => b.latestInsiderFiling.localeCompare(a.latestInsiderFiling));
    if (sort === "Members") data.sort((a, b) => b.memberCount - a.memberCount);
    return data;
  }, [filters, payload]);
  const selected =
    rows.find((s) => s.ticker === picked) ?? rows.find((s) => s.representative.id === activeId) ?? rows[0];
  const t = selected?.representative;
  useEffect(() => {
    if (t && t.id !== activeId) onSelect(t);
  }, [t, activeId, onSelect]);
  const offsets = rows.flatMap((r) =>
    r.closest && r.closest.gap <= 90
      ? [
          {
            ticker: r.ticker,
            offset: daysBetween(r.closest.insider.transactionDate, r.closest.purchase.transactionDate),
            member: r.closest.purchase.politician.fullName
          }
        ]
      : []
  );
  const pair = selected?.closest;
  const control = (k: keyof typeof defaults, label: string, values?: string[]) => (
    <label>
      {label}
      {values ? (
        <select value={filters[k]} onChange={(e) => set({ ...filters, [k]: e.target.value })}>
          {k !== "sort" && <option value="">All</option>}
          {values.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : (
        <input
          type={k === "q" ? "search" : "number"}
          min="0"
          placeholder={k === "q" ? "Symbol or person" : "0"}
          value={filters[k]}
          onChange={(e) => set({ ...filters, [k]: e.target.value })}
        />
      )}
    </label>
  );
  const choices = (field: "party" | "chamber") =>
    [...new Set(payload?.history.flatMap((p) => (p.politician[field] ? [p.politician[field]!] : [])))].sort();
  return (
    <section className="feature-page">
      <div className="eyebrow">D-REVEAL · INSIDERS × CONGRESS</div>
      <h1>Convergence</h1>
      <p>
        Closest purchases by trade date for tickers with a filing in the last 35 days. Prior activity does not
        establish a current holding.
      </p>
      {error && (
        <div className="feature-error" role="alert">
          {error}
        </div>
      )}
      {!payload && !error && <div className="feature-loading">Matching congressional history…</div>}
      {payload && (
        <>
          {payload.failed.length > 0 && (
            <div role="alert" className="feature-error">
              Congress data unavailable for {payload.failed.length} tickers. Coverage is partial.
            </div>
          )}
          <div className="toolbar">
            {control("q", "Search")}
            {control("role", "Insider role", Object.keys(roleFilters))}
            {control("proximity", "Trade gap", [
              "0–7 days",
              "8–14 days",
              "15–30 days",
              "31–60 days",
              "61–90 days",
              "Historical",
              "Insider only",
              "Unavailable"
            ])}
            {control("sort", "Rank by", ["Closest trades", "Purchase value", "Newest filing", "Members"])}
            <button
              onClick={() => {
                set(defaults);
                pick("");
              }}
            >
              Reset
            </button>
          </div>
          <details className="desk-options">
            <summary>Member, value and instrument filters</summary>
            <div className="toolbar">
              {control("party", "Party", choices("party"))}
              {control("chamber", "Chamber", choices("chamber"))}
              {control("min", "Min lot ($)")}
              {control("people", "Min insiders")}
              {control("members", "Min members")}
              {control("stock", "Asset", ["Stocks only"])}
              {control("sale", "After purchase", ["Sale reported"])}
            </div>
          </details>
          <div className="statline">
            {rows.length} tickers · {rows.filter((s) => s.closest && s.closest.gap <= 90).length} within 90
            days · {rows.filter((s) => s.closest && s.closest.gap > 90).length} historical ·{" "}
            {rows.filter((s) => s.coverage === "unavailable").length} unavailable
          </div>
          {offsets.length > 0 && (
            <details className="desk-options">
              <summary>Which trade came first? · {offsets.length} pairs</summary>
              <p>
                Congress purchase date relative to the insider purchase. Select a symbol to inspect the
                closest pair.
              </p>
              <div className="offset-map">
                <div className="offset-axis">
                  <span>−90 days</span>
                  <span>Same day</span>
                  <span>+90 days</span>
                </div>
                {offsets.map(({ ticker, offset, member }) => (
                  <button
                    key={ticker}
                    title={member}
                    aria-pressed={selected?.ticker === ticker}
                    onClick={() => pick(ticker)}
                  >
                    <strong>{ticker}</strong>
                    <span>
                      <i style={{ left: 50 + offset / 1.8 + "%" }} />
                    </span>
                    <small>
                      {offset === 0
                        ? "Same day"
                        : Math.abs(offset) + "d " + (offset < 0 ? "earlier" : "later")}
                    </small>
                  </button>
                ))}
              </div>
            </details>
          )}
          <div className="desk-columns">
            <div className="table-scroll">
              <table className="desk-table">
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Trade gap</th>
                    <th>Insiders</th>
                    <th>Members</th>
                    <th>Insider $</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr
                      key={s.ticker}
                      className={s === selected ? "chosen" : ""}
                      onClick={() => pick(s.ticker)}
                    >
                      <td>
                        <button onClick={() => pick(s.ticker)}>{s.ticker}</button>
                      </td>
                      <td>
                        {s.closest ? (
                          <span className={s.closest.gap <= 90 ? "gold" : ""}>
                            {s.closest.gap}d {s.closest.gap > 90 ? "· historical" : ""}
                            <i
                              className="gap"
                              style={{ width: Math.max(3, 100 / (1 + s.closest.gap / 30)) + "%" }}
                            />
                          </span>
                        ) : (
                          s.proximity
                        )}
                      </td>
                      <td>{s.insiderCount}</td>
                      <td>{s.coverage === "available" ? s.memberCount : "—"}</td>
                      <td>{money(s.insiderValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && <p>No matching tickers. Adjust the filters.</p>}
            </div>
            {selected && t && (
              <aside className="panel dossier">
                <div className="eyebrow">{selected.proximity}</div>
                <h2>
                  {t.ticker} · {t.companyName}
                </h2>
                <p>
                  {selected.insiderCount} unique insiders · {selected.insiderTradeCount} lots
                </p>
                <div className="pair">
                  <b>{t.insiderName}</b>
                  <small>{t.role ?? "Role unavailable"}</small>Traded {day(t.transactionDate)} · Filed{" "}
                  {day(t.filingDate)}
                </div>
                {pair ? (
                  <>
                    <div className="pair member">
                      <button onClick={() => onOpenCongress(pair.purchase.politician.id)}>
                        {pair.purchase.politician.fullName} ↗
                      </button>
                      <small>
                        {[
                          pair.purchase.politician.chamber,
                          pair.purchase.politician.party,
                          pair.purchase.assetType,
                          pair.purchase.owner
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                      Traded {day(pair.purchase.transactionDate)} · Reported{" "}
                      {pair.purchase.reportDate?.slice(0, 10) ?? "—"}
                    </div>
                    <p>
                      {pair.gap} days between trades · {pair.disclosureGap ?? "Unknown"} days between
                      disclosures
                    </p>
                    <p>
                      Later disclosure <b>{pair.knownOn ?? "Unknown"}</b>
                    </p>
                    {pair.laterSale && (
                      <p className="gold">
                        Same member reported a later sale on {day(pair.laterSale.transactionDate)}.
                      </p>
                    )}
                    <details>
                      <summary>All matching members ({selected.memberCount})</summary>
                      {selected.politicianDetails.map((p) => (
                        <p key={p.id}>
                          <button onClick={() => onOpenCongress(p.id)}>{p.fullName}</button> · {p.tradeCount}{" "}
                          buys · {money(p.disclosedValue)} midpoint total
                        </p>
                      ))}
                    </details>
                  </>
                ) : (
                  <p>
                    {selected.coverage === "available"
                      ? "No matching purchase found."
                      : "Congress lookup failed."}
                  </p>
                )}
                <button className="primary-action" onClick={() => onOpenSignal(t)}>
                  Inspect selected lot →
                </button>
              </aside>
            )}
          </div>
        </>
      )}
    </section>
  );
}
