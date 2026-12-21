import { reactionStats } from "@dreveal/core";
import { useEffect, useMemo, useState } from "react";
import type { Candle, DisclosureReaction, StockEvidence, Trade } from "../../types";

type ChartRange = "3M" | "1Y" | "3Y";

const rangeDays: Record<ChartRange, number> = { "3M": 92, "1Y": 366, "3Y": 1_100 };

const formatMoney = (value?: number) =>
  value === undefined
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        notation: "compact",
        maximumFractionDigits: 1
      }).format(value);

const formatPercent = (value: number | null) =>
  value === null ? "FORMING" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;

export function SignalDnaView({ trade, refresh }: { trade: Trade | null; refresh: number }) {
  const [evidence, setEvidence] = useState<StockEvidence | null>(null);
  const [range, setRange] = useState<ChartRange>("1Y");
  const [showVolume, setShowVolume] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trade) return;
    const controller = new AbortController();
    setEvidence(null);
    setError(null);
    fetch(`/api/dreveal/stock/${encodeURIComponent(trade.ticker)}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Unable to load signal evidence");
        return payload as StockEvidence;
      })
      .then(setEvidence)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Unable to load signal evidence");
      });
    return () => controller.abort();
  }, [trade, refresh]);

  const [filing, setFiling] = useState("");
  useEffect(() => {
    setFiling("");
    if (!trade) return;
    if (trade.sourceUrl && /^https?:\/\//i.test(trade.sourceUrl)) {
      setFiling(trade.sourceUrl);
      return;
    }
    const controller = new AbortController();
    fetch("/api/dreveal/source/" + encodeURIComponent(trade.id), { signal: controller.signal })
      .then((r) => r.json())
      .then((r) => {
        if (!controller.signal.aborted && /^https?:/.test(r.url)) setFiling(r.url);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [trade?.id]);
  const stats = reactionStats(evidence?.reactions ?? []);
  const hitRate = stats.positiveRate === null ? null : stats.positiveRate * 100;
  const median = stats.median;
  if (!trade) {
    return (
      <section className="feature-page empty-feature">
        <div className="eyebrow">SIGNAL DNA</div>
        <h1>
          Select a live signal
          <br />
          <em>to inspect its history.</em>
        </h1>
        <p>Choose a ticker from Live radar or Convergence first.</p>
      </section>
    );
  }

  return (
    <section className="feature-page signal-dna-page">
      <div className="signal-title-row">
        <div>
          <div className="eyebrow">D‑REVEAL · HISTORICAL EVIDENCE</div>
          <h1>
            {trade.ticker} <em>Signal DNA</em>
          </h1>
          <p>
            {trade.companyName} · {trade.role ?? "Role unavailable"} · Traded{" "}
            {trade.transactionDate.slice(0, 10)} ·{" "}
            <a
              target="_blank"
              rel="noreferrer"
              href={
                filing ||
                (trade.country === "US" && trade.insiderCik
                  ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(trade.insiderCik)}&owner=only&type=4`
                  : "https://www.dreveal.io/d-insider")
              }
            >
              {filing
                ? "Original filing"
                : trade.country === "US" && trade.insiderCik
                  ? "Search SEC by insider"
                  : "D-Insider dashboard"}{" "}
              ↗
            </a>
          </p>
        </div>
        <div className="current-signal">
          <span>SELECTED PURCHASE</span>
          <strong>{formatMoney(trade.totalValue)}</strong>
          <small>
            {trade.insiderName} · filed {trade.filingDate.slice(0, 10)}
          </small>
        </div>
      </div>

      {error ? <div className="feature-error">{error}</div> : null}
      {!evidence && !error ? (
        <div className="feature-loading">
          <i />
          Loading daily prices…
        </div>
      ) : null}

      {evidence?.availability === "no_active_purchase" ? (
        <div className="panel signal-unavailable">
          <span>CONGRESS-ONLY TICKER</span>
          <h2>No active D‑Insider convergence for {trade.ticker}</h2>
          <p>
            This stock remains visible in the member’s congressional history, but it has no qualifying
            open-market insider purchase in the current 35-day D‑Insider universe. Signal DNA and Investigator
            are therefore unavailable for this ticker.
          </p>
        </div>
      ) : evidence ? (
        <>
          <div className="dna-stats">
            <Metric label="Price candles" value={String(evidence.candles.length)} detail="up to 3 years" />
            <Metric
              label="Purchase lots"
              value={String(evidence.trades.length)}
              detail="D‑REVEAL code P only"
            />
            <Metric
              label="28-day hit rate"
              value={hitRate === null ? "—" : `${hitRate.toFixed(0)}%`}
              detail={`${stats.count} windows · ${stats.completedLots} lots`}
            />
            <Metric
              label="Median 28-day move"
              value={median === null ? "—" : formatPercent(median)}
              detail="four-week reaction"
              tone={median ?? undefined}
            />
          </div>

          <div className="statline">
            Coverage {evidence.candles[0]?.date ?? "—"} – {evidence.candles.at(-1)?.date ?? "—"} ·{" "}
            {stats.independentWindows} non-overlapping windows · Median 28D excess vs SPY{" "}
            {stats.excess.median === null ? "unavailable" : stats.excess.median.toFixed(2) + " pp"} (
            {stats.excess.count} pairs)
          </div>
          <div className="panel dna-chart-panel">
            <div className="panel-heading">
              <div>
                <span>PRICE × DISCLOSURE TIMELINE</span>
                <h2>Reaction map</h2>
              </div>
              <div className="chart-controls">
                <button
                  className={showVolume ? "volume-toggle active" : "volume-toggle"}
                  onClick={() => setShowVolume((visible) => !visible)}
                  aria-pressed={showVolume}
                >
                  <i />
                  Market volume {showVolume ? "on" : "off"}
                </button>
                <div className="range-switcher">
                  {(["3M", "1Y", "3Y"] as ChartRange[]).map((item) => (
                    <button
                      key={item}
                      className={range === item ? "active" : ""}
                      onClick={() => setRange(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <PriceTimeline
              candles={evidence.candles}
              trades={evidence.trades}
              range={range}
              showVolume={showVolume}
            />
            <div className="chart-key">
              <span>
                <i className="price-key" /> daily price
              </span>
              <span>
                <i className="event-key" /> filing date
              </span>
              {showVolume ? (
                <span>
                  <i className="volume-key" /> market volume
                </span>
              ) : null}
              <span>Entry at next close · exit at or after the calendar horizon · — missing prices</span>
            </div>
          </div>

          <div className="panel dna-history">
            <div className="panel-heading">
              <div>
                <span>HISTORICAL RESPONSE</span>
                <h2>Purchase-by-purchase outcomes</h2>
              </div>
              <small>{evidence.reactions.length} events</small>
            </div>
            <div className="reaction-table">
              <div className="reaction-row reaction-header">
                <span>Filed</span>
                <span>Insider</span>
                <span>Value</span>
                <span>7 days</span>
                <span>14 days</span>
                <span>28 days</span>
                <span>90 days</span>
              </div>
              {evidence.trades.map((historicalTrade) => {
                const reaction = evidence.reactions.find((item) => item.eventId === historicalTrade.id);
                return <ReactionRow key={historicalTrade.id} trade={historicalTrade} reaction={reaction} />;
              })}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function Metric({
  label,
  value,
  detail,
  tone
}: {
  label: string;
  value: string;
  detail: string;
  tone?: number | undefined;
}) {
  const toneClass = tone === undefined ? "" : tone >= 0 ? "positive" : "negative";
  return (
    <div className="dna-metric">
      <span>{label}</span>
      <strong className={toneClass}>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function ReactionRow({ trade, reaction }: { trade: Trade; reaction?: DisclosureReaction | undefined }) {
  const valueAt = (horizon: number) =>
    reaction?.outcomes.find((outcome) => outcome.horizon === horizon)?.returnPercent ?? null;
  return (
    <div
      className="reaction-row"
      title={`Traded ${trade.transactionDate} · ${trade.role ?? "Role unavailable"} · ${trade.id}`}
    >
      <time>{trade.filingDate.slice(0, 10)}</time>
      <span>{trade.insiderName}</span>
      <b>{formatMoney(trade.totalValue)}</b>
      {[7, 14, 28, 90].map((horizon) => {
        const value = valueAt(horizon);
        if (reaction?.outcomes.find((o) => o.horizon === horizon)?.status === "insufficient")
          return (
            <strong key={horizon} title="Insufficient prices">
              —
            </strong>
          );
        return (
          <strong key={horizon} className={value === null ? "forming" : value >= 0 ? "positive" : "negative"}>
            {formatPercent(value)}
          </strong>
        );
      })}
    </div>
  );
}

function PriceTimeline({
  candles,
  trades,
  range,
  showVolume
}: {
  candles: Candle[];
  trades: Trade[];
  range: ChartRange;
  showVolume: boolean;
}) {
  const [bars, setBars] = useState(false);
  const visible = useMemo(() => {
    const latest = candles.at(-1);
    if (!latest) return [];
    const cutoff = new Date(`${latest.date}T00:00:00Z`).getTime() - rangeDays[range] * 86_400_000;
    return candles.filter((candle) => new Date(`${candle.date}T00:00:00Z`).getTime() >= cutoff);
  }, [candles, range]);
  const sampled = visible;
  if (sampled.length < 2)
    return <div className="chart-empty">No candle history available for this range.</div>;
  const width = 1000;
  const height = 320;
  const padX = 28;
  const padY = 24;
  const priceBottom = showVolume ? 218 : height - padY;
  const volumeTop = 238;
  const volumeBottom = height - padY;
  const closes = sampled.map((candle) => candle.close);
  const min = Math.min(...(bars ? sampled.map((c) => c.low) : closes));
  const max = Math.max(...(bars ? sampled.map((c) => c.high) : closes));
  const spread = max - min || 1;
  const xAt = (index: number) => padX + (index / (sampled.length - 1)) * (width - padX * 2);
  const yAt = (close: number) => padY + ((max - close) / spread) * (priceBottom - padY);
  const maxVolume = Math.max(...sampled.map((candle) => candle.volume), 1);
  const barWidth = Math.max(1, ((width - padX * 2) / sampled.length) * 0.72);
  const points = sampled.map((candle, index) => `${xAt(index)},${yAt(candle.close)}`).join(" ");
  const firstDate = sampled[0]?.date ?? "";
  const lastDate = sampled.at(-1)?.date ?? "";
  const events = trades
    .filter(
      (trade) => trade.filingDate.slice(0, 10) >= firstDate && trade.filingDate.slice(0, 10) <= lastDate
    )
    .map((trade) => {
      const index = sampled.findIndex((candle) => candle.date >= trade.filingDate.slice(0, 10));
      return { trade, index: index < 0 ? sampled.length - 1 : index };
    });

  return (
    <div className="price-timeline">
      <button className="refresh" aria-pressed={bars} onClick={() => setBars((v) => !v)}>
        {bars ? "Show close line" : "Show OHLC candles"}
      </button>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${range} price and market-volume history with open-market purchase markers`}
      >
        <defs>
          <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#55d1aa" stopOpacity=".22" />
            <stop offset="1" stopColor="#55d1aa" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((line) => (
          <line
            key={line}
            className="grid-line"
            x1={padX}
            y1={padY + line * ((priceBottom - padY) / 4)}
            x2={width - padX}
            y2={padY + line * ((priceBottom - padY) / 4)}
          />
        ))}
        {showVolume ? (
          <g className="volume-bars">
            <line
              className="volume-baseline"
              x1={padX}
              y1={volumeBottom}
              x2={width - padX}
              y2={volumeBottom}
            />
            {sampled.map((candle, index) => {
              const barHeight = Math.max(1, (candle.volume / maxVolume) * (volumeBottom - volumeTop));
              return (
                <rect
                  key={candle.date}
                  className={candle.close >= candle.open ? "volume-up" : "volume-down"}
                  x={xAt(index) - barWidth / 2}
                  y={volumeBottom - barHeight}
                  width={barWidth}
                  height={barHeight}
                >
                  <title>
                    {candle.date}:{" "}
                    {new Intl.NumberFormat("en-US", { notation: "compact" }).format(candle.volume)} shares
                  </title>
                </rect>
              );
            })}
            <text className="volume-label" x={padX} y={volumeTop - 6}>
              MARKET VOLUME
            </text>
          </g>
        ) : null}
        {bars ? (
          sampled.map((c, i) => (
            <g key={c.date} stroke={c.close >= c.open ? "#52d7ad" : "#f27f66"}>
              <title>
                {c.date} O {c.open} H {c.high} L {c.low} C {c.close} V {c.volume}
              </title>
              <line x1={xAt(i)} x2={xAt(i)} y1={yAt(c.high)} y2={yAt(c.low)} strokeWidth=".8" />
              <line
                x1={xAt(i)}
                x2={xAt(i)}
                y1={yAt(c.open)}
                y2={yAt(c.close) + 0.15}
                strokeWidth={barWidth}
              />
            </g>
          ))
        ) : (
          <>
            <polygon
              className="price-area"
              points={`${padX},${priceBottom} ${points} ${width - padX},${priceBottom}`}
            />
            <polyline className="price-line" points={points} />
          </>
        )}
        {events.map(({ trade: event, index }) => (
          <g key={event.id}>
            <line className="event-stem" x1={xAt(index)} y1={padY} x2={xAt(index)} y2={priceBottom} />
            <circle className="event-dot" cx={xAt(index)} cy={yAt(sampled[index]?.close ?? min)} r="5">
              <title>
                {event.filingDate.slice(0, 10)}: {event.insiderName}, {formatMoney(event.totalValue)}
              </title>
            </circle>
          </g>
        ))}
        <text className="axis-label" x={padX} y={height - 5}>
          {firstDate}
        </text>
        <text className="axis-label" x={width - padX} y={height - 5} textAnchor="end">
          {lastDate}
        </text>
        <text className="axis-price" x={width - padX} y={padY + 4} textAnchor="end">
          ${max.toFixed(2)}
        </text>
        <text className="axis-price" x={width - padX} y={priceBottom - 5} textAnchor="end">
          ${min.toFixed(2)}
        </text>
      </svg>
    </div>
  );
}
