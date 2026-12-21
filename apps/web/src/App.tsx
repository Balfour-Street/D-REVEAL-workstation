import { StudyView, ShadowView, WatchView, request, type Watch } from "./features/Workspace";
import { useEffect, useMemo, useState } from "react";
import logo from "../../../logo.png";
import type { Health, Trade } from "./types";
import { CongressView } from "./features/congress/CongressView";
import { ConvergenceView } from "./features/convergence/ConvergenceView";
import { emptyTradeFilters, FilterPanel, type TradeFilters } from "./features/filters/FilterPanel";
import { InvestigatorView } from "./features/investigator/InvestigatorView";
import { SignalDnaView } from "./features/signal-dna/SignalDnaView";

const formatValue = (value?: number) => {
  if (value === undefined) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1
  }).format(value);
};

const feedPageSize = 50;

export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [activeUniverseTrades, setActiveUniverseTrades] = useState<Trade[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Trade | null>(null);
  const [view, setView] = useState<
    "radar" | "congress" | "convergence" | "signal" | "investigator" | "watch" | "shadow" | "study"
  >("radar");
  const [selectedCongressPolitician, setSelectedCongressPolitician] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<TradeFilters>(emptyTradeFilters);
  const [appliedFilters, setAppliedFilters] = useState<TradeFilters>(emptyTradeFilters);
  const [loadingTrades, setLoadingTrades] = useState(true);
  const [feedPage, setFeedPage] = useState(0);

  const [watch, update] = useState<Watch>({ tickers: [], alerts: [] });
  const [last, setLast] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    void request<Watch>("watch")
      .then(update)
      .catch(() => setError("Watchlist unavailable"));
  }, [last, view]);
  const [requests, setRequests] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setRefresh((r) => r + 1), 15 * 60000);
    const clock = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const get = async (url: string) => {
      const res = await fetch(url, { signal: controller.signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load workstation");
      return json;
    };
    setLoadingTrades(true);
    Promise.all([
      get("/api/health"),
      get("/api/dreveal/trades?all=true&active=true"),
      appliedFilters.clustersOnly ? get("/api/dreveal/trades?all=true&active=true&clustersOnly=true") : null
    ])
      .then(([h, p, c]) => {
        if (controller.signal.aborted) return;
        const all: Trade[] = p.data;
        setHealth(h);
        setActiveUniverseTrades(all);
        const visible: Trade[] = (c?.data ?? all).filter(
          (t: Trade) =>
            t.ticker.toUpperCase().includes(appliedFilters.ticker.trim().toUpperCase()) &&
            (!appliedFilters.country || t.country === appliedFilters.country) &&
            (!appliedFilters.minValue || (t.totalValue ?? 0) >= Number(appliedFilters.minValue))
        );
        setTrades(visible);
        setFeedPage((page) => Math.min(page, Math.max(0, Math.ceil(visible.length / feedPageSize) - 1)));
        setSelected(
          (old) =>
            visible.find((t) => t.id === old?.id) ?? all.find((t) => t.id === old?.id) ?? visible[0] ?? null
        );
        setLast(p.fetchedAt);
        setRequests(p.requests);
        setNow(Date.now());
        setError(null);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTrades(false);
      });
    return () => controller.abort();
  }, [refresh, appliedFilters]);
  const loadTrades = (value: TradeFilters) => {
    setSelected(null);
    setAppliedFilters({ ...value });
    setFeedPage(0);
  };
  const tickers = useMemo(() => {
    const unique = new Map<string, Trade>();
    for (const trade of trades) if (!unique.has(trade.ticker)) unique.set(trade.ticker, trade);
    return [...unique.values()];
  }, [trades]);

  const feedPageCount = Math.max(1, Math.ceil(trades.length / feedPageSize));
  const visibleTrades = useMemo(
    () => trades.slice(feedPage * feedPageSize, (feedPage + 1) * feedPageSize),
    [feedPage, trades]
  );

  const activeFilterCount = Object.entries(appliedFilters).filter(
    ([, value]) => value !== "" && value !== false
  ).length;
  const activeInsiderTickers = useMemo(
    () => new Set(activeUniverseTrades.map((trade) => trade.ticker.toUpperCase())),
    [activeUniverseTrades]
  );
  const openSignalDna = (ticker?: string) => {
    if (ticker) {
      const matchingTrade = activeUniverseTrades.find(
        (trade) => trade.ticker.toUpperCase() === ticker.toUpperCase()
      );
      if (!matchingTrade) return;
      setSelected(matchingTrade);
    }
    if (!ticker && !selected) return;
    setView("signal");
  };
  const openCongress = (politician?: string) => {
    setSelectedCongressPolitician(politician ?? null);
    setView("congress");
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);
  return (
    <div className="workstation">
      <header className="topbar">
        <div className="brand">
          <img className="brand-mark" src={logo} alt="" width="36" height="36" />
          <strong>D‑REVEAL</strong>
          <span>WORKSTATION</span>
        </div>
        <div className="topbar-copy">LOCAL RESEARCH · {requests} API CALLS</div>
        <div className={`live-status ${error ? "is-error" : ""}`}>
          {loadingTrades
            ? "Updating…"
            : error
              ? "Update failed"
              : !last || now - Date.parse(last) > 20 * 60000
                ? "Stale"
                : "Updated " + new Date(last).toLocaleTimeString()}{" "}
        </div>
        <button
          className="refresh"
          disabled={loadingTrades}
          title={`${requests} D-REVEAL requests this session · 5 min server cache`}
          onClick={() => setRefresh((r) => r + 1)}
        >
          ↻ Refresh
        </button>
      </header>

      <aside className="sidebar">
        <div className="section-label">Workspace</div>
        <button
          className={view === "radar" ? "nav-button active" : "nav-button"}
          onClick={() => setView("radar")}
        >
          <span>⌁</span> Live radar
        </button>
        <button
          className={view === "congress" ? "nav-button active" : "nav-button"}
          onClick={() => openCongress()}
        >
          <span>◫</span> Congress
        </button>
        <button
          className={view === "convergence" ? "nav-button active" : "nav-button"}
          onClick={() => setView("convergence")}
        >
          <span>◎</span> Convergence
        </button>
        <button
          className={view === "signal" ? "nav-button active" : "nav-button"}
          onClick={() => openSignalDna()}
        >
          <span>⌗</span> Signal DNA
        </button>
        <button
          className={view === "investigator" ? "nav-button active" : "nav-button"}
          onClick={() => setView("investigator")}
        >
          <span>✦</span> Investigator
        </button>
        <button
          className={view === "study" ? "nav-button active" : "nav-button"}
          onClick={() => setView("study")}
        >
          <span>↗</span> Strategy lab
        </button>
        <button
          className={view === "shadow" ? "nav-button active" : "nav-button"}
          onClick={() => setView("shadow")}
        >
          <span>≋</span> Shadow Flow
        </button>
        <button
          className={view === "watch" ? "nav-button active" : "nav-button"}
          onClick={() => setView("watch")}
        >
          <span>☆</span> Watchlist{" "}
          {watch.alerts.some((a) => !a.seen) && (
            <b className="gold">{watch.alerts.filter((a) => !a.seen).length}</b>
          )}
        </button>
        <div className="section-label provider-heading">Configured</div>
        <Connection label="D‑REVEAL" ready={health?.core.dReveal.configured} />
        <Connection label="Brave Search" ready={health?.search.brave.configured} />
        {health &&
          Object.entries(health.providers).map(([id, provider]) => (
            <Connection key={id} label={id} ready={provider.configured} detail={provider.model} />
          ))}
        <div className="sidebar-note">
          Keys remain in the local server and are never returned to this browser.
        </div>
      </aside>

      <main className="main-content">
        {error && (
          <div role="alert" className="feature-error">
            {error} {last ? "Showing the last successful snapshot." : "Check D-REVEAL settings and retry."}
          </div>
        )}
        {view === "watch" ? (
          <WatchView watch={watch} active={activeUniverseTrades} onOpen={openSignalDna} onChange={update} />
        ) : view === "study" ? (
          <StudyView ticker={selected?.ticker ?? ""} />
        ) : view === "shadow" ? (
          <ShadowView />
        ) : view === "radar" ? (
          <>
            <section className="hero-row">
              <div>
                <div className="eyebrow">D‑INSIDER · ACTIVE DISCOVERY WINDOW</div>
                <h1>
                  Purchase radar <em>· 35 days</em>
                </h1>
                <p>Code P purchases filed in the past 35 days · up to three years of daily prices.</p>
              </div>
              <div className="window-dial">
                <span>35</span>
                <small>
                  DAY LIVE
                  <br />
                  UNIVERSE
                </small>
              </div>
            </section>

            <section className="stats-row">
              <Stat label="Purchase lots" value={String(trades.length)} detail="transaction code P only" />
              <Stat
                label="Active tickers"
                value={String(tickers.length)}
                detail="matching the current view"
              />
              <Stat label="Reaction thesis" value="28D" detail="measured from public filing" />
            </section>

            <section className="workspace-grid">
              <div className="panel network-panel">
                <div className="panel-heading">
                  <div>
                    <span>INSIDER PULSE MAP</span>
                    <h2>
                      Recent purchase network{" "}
                      <small className="result-count">
                        {loadingTrades && tickers.length === 0
                          ? "Loading D‑REVEAL…"
                          : `${Math.min(18, tickers.length)} of ${tickers.length} tickers`}
                      </small>
                    </h2>
                  </div>
                  <button onClick={() => setView("convergence")}>Compare with Congress →</button>
                </div>
                {loadingTrades && tickers.length === 0 ? (
                  <NetworkLoading />
                ) : (
                  <PulseMap trades={tickers.slice(0, 18)} selected={selected} onSelect={setSelected} />
                )}
              </div>
              <div className="panel evidence-panel">
                <div className="panel-heading">
                  <div>
                    <span>SELECTED SIGNAL</span>
                    <h2>{selected?.ticker ?? "—"}</h2>
                  </div>
                </div>
                {selected ? (
                  <SignalDetail trade={selected} onOpen={() => openSignalDna()} />
                ) : (
                  <p className="muted">Select a ticker.</p>
                )}
              </div>
            </section>

            <section className="feed-section">
              <div className="panel-heading">
                <div>
                  <span>DISCLOSURE FEED · CODE P</span>
                  <h2>
                    Latest reported purchases <small className="result-count">{trades.length} results</small>
                  </h2>
                </div>
                <button
                  className={filtersOpen ? "active-control" : ""}
                  onClick={() => setFiltersOpen((open) => !open)}
                >
                  Filters{activeFilterCount ? ` · ${activeFilterCount}` : ""}
                </button>
              </div>
              {filtersOpen ? (
                <FilterPanel
                  value={filters}
                  loading={loadingTrades}
                  onChange={setFilters}
                  onApply={() => loadTrades(filters)}
                  onClear={() => {
                    setFilters(emptyTradeFilters);
                    void loadTrades(emptyTradeFilters);
                  }}
                />
              ) : null}
              <div className="trade-table" role="table">
                {visibleTrades.map((trade) => (
                  <button className="trade-row" key={trade.id} onClick={() => setSelected(trade)} role="row">
                    <strong>{trade.ticker}</strong>
                    <span>{trade.companyName}</span>
                    <span>{trade.insiderName}</span>
                    <span>{trade.role ?? "Insider"}</span>
                    <b>{formatValue(trade.totalValue)}</b>
                    <time>{trade.filingDate.slice(0, 10)}</time>
                  </button>
                ))}
                {loadingTrades && trades.length === 0 ? (
                  <div className="empty-results">Loading every active D‑REVEAL page…</div>
                ) : null}
                {!loadingTrades && trades.length === 0 ? (
                  <div className="empty-results">
                    No open-market purchases match these filters. Clear one or more constraints and try again.
                  </div>
                ) : null}
              </div>
              {trades.length > feedPageSize ? (
                <div className="feed-pagination">
                  <span>
                    {feedPage * feedPageSize + 1}–{Math.min((feedPage + 1) * feedPageSize, trades.length)} of{" "}
                    {trades.length}
                  </span>
                  <div>
                    <button
                      onClick={() => setFeedPage((page) => Math.max(0, page - 1))}
                      disabled={feedPage === 0}
                    >
                      ← Previous
                    </button>
                    <strong>
                      Page {feedPage + 1} / {feedPageCount}
                    </strong>
                    <button
                      onClick={() => setFeedPage((page) => Math.min(feedPageCount - 1, page + 1))}
                      disabled={feedPage >= feedPageCount - 1}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          </>
        ) : view === "congress" ? (
          <CongressView
            refresh={refresh}
            initialPolitician={selectedCongressPolitician}
            activeInsiderTickers={activeInsiderTickers}
            onOpenSignal={openSignalDna}
          />
        ) : view === "convergence" ? (
          <ConvergenceView
            refresh={refresh}
            activeId={selected?.id}
            onSelect={setSelected}
            onOpenSignal={(t) => {
              setSelected(t);
              setView("signal");
            }}
            onOpenCongress={openCongress}
          />
        ) : view === "signal" ? (
          <SignalDnaView trade={selected} refresh={refresh} />
        ) : (
          <InvestigatorView health={health} selected={selected} />
        )}
      </main>
    </div>
  );
}

function Connection({
  label,
  ready,
  detail
}: {
  label: string;
  ready: boolean | undefined;
  detail?: string;
}) {
  return (
    <div className="connection">
      <i className={ready ? "ready" : ""} />
      <div>
        <strong>{label}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function NetworkLoading() {
  return (
    <div className="network-loading" role="status" aria-live="polite">
      <div className="network-loader" aria-hidden="true">
        <i />
        <i />
        <i />
        <b>D‑INSIDER</b>
      </div>
      <strong>Building the active purchase universe</strong>
      <span>Retrieving every qualifying open-market purchase…</span>
    </div>
  );
}

function PulseMap({
  trades,
  selected,
  onSelect
}: {
  trades: Trade[];
  selected: Trade | null;
  onSelect: (trade: Trade) => void;
}) {
  const positions = trades.map((_, index) => {
    const angle = (index / Math.max(trades.length, 1)) * Math.PI * 2 - Math.PI / 2;
    return [50 + Math.cos(angle) * 39, 50 + Math.sin(angle) * 39] as const;
  });
  return (
    <div className="pulse-map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Network of recently disclosed stocks">
        {trades.map((trade, index) => {
          const point = positions[index] ?? [50, 50];
          return <line key={`line-${trade.id}`} x1="50" y1="51" x2={point[0]} y2={point[1]} />;
        })}
      </svg>
      <button className="hub-node" aria-label="D-Insider data source">
        D‑INSIDER<small>LIVE</small>
      </button>
      {trades.map((trade, index) => {
        const point = positions[index] ?? [50, 50];
        return (
          <button
            key={trade.id}
            className={selected?.ticker === trade.ticker ? "ticker-node selected" : "ticker-node"}
            style={{ left: `${point[0]}%`, top: `${point[1]}%` }}
            onClick={() => onSelect(trade)}
          >
            <strong>{trade.ticker}</strong>
            <small>{formatValue(trade.totalValue)}</small>
          </button>
        );
      })}
    </div>
  );
}

function SignalDetail({ trade, onOpen }: { trade: Trade; onOpen: () => void }) {
  const age = Math.max(0, Math.floor((Date.now() - Date.parse(trade.filingDate.slice(0, 10))) / 86400000));

  return (
    <div className="signal-detail">
      <div className="company-name">{trade.companyName}</div>
      <div className="signal-value">{formatValue(trade.totalValue)}</div>
      <div className="detail-grid">
        <span>
          Insider<strong>{trade.insiderName}</strong>
        </span>
        <span>
          Role<strong>{trade.role ?? "Not specified"}</strong>
        </span>
        <span>
          Filed<strong>{trade.filingDate.slice(0, 10)}</strong>
        </span>
        <span>
          Country<strong>{trade.country}</strong>
        </span>
      </div>
      <div className="reaction-clock">
        <div className="reaction-copy">
          <span>28-DAY REACTION CLOCK</span>
          <strong>{age >= 28 ? "Horizon reached" : `Day ${age} of 28`}</strong>
        </div>
        <div className="clock-track">
          <i style={{ width: `${Math.min(100, (age * 100) / 28)}%` }} />
        </div>
        <div className="clock-labels">
          <span>Discovery</span>
          <span>Forming</span>
          <span>Maturing</span>
          <span>Verdict</span>
        </div>
      </div>
      <button className="primary-action" onClick={onOpen}>
        Open signal DNA →
      </button>
    </div>
  );
}
