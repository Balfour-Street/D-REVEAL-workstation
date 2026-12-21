import { useEffect, useMemo, useState } from "react";
import type { CongressPoliticianProfile, CongressSnapshot, PoliticianTrade } from "../../types";

const famousNames = [
  "Nancy Pelosi",
  "Tommy Tuberville",
  "Dan Crenshaw",
  "Ro Khanna",
  "Marjorie Taylor Greene"
];

const formatValue = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1
  }).format(value);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

const identityLine = (profile: CongressPoliticianProfile) =>
  [profile.party, profile.chamber, profile.district ?? profile.state].filter(Boolean).join(" · ") ||
  "Public disclosure record";

const transactionLabel = (value?: string) => {
  if (value?.toUpperCase() === "P") return "Purchase";
  if (value?.toUpperCase() === "S") return "Sale";
  if (value?.toUpperCase() === "E") return "Exchange";
  return value ?? "Transaction";
};

export function CongressView({
  initialPolitician,
  refresh,
  activeInsiderTickers,
  onOpenSignal
}: {
  refresh: number;
  initialPolitician: string | null;
  activeInsiderTickers: ReadonlySet<string>;
  onOpenSignal: (ticker: string) => void;
}) {
  const [snapshot, setSnapshot] = useState<CongressSnapshot | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileDetail, setProfileDetail] = useState<CongressPoliticianProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [party, setParty] = useState("");
  const [chamber, setChamber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    fetch("/api/dreveal/congress", { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Unable to load congressional disclosures");
        return payload as CongressSnapshot;
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setSnapshot(payload);
        const requested = initialPolitician
          ? payload.profiles.find((profile) => profile.id === initialPolitician)
          : null;
        const pelosi = payload.profiles.find((profile) =>
          profile.fullName.toLowerCase().includes("nancy pelosi")
        );
        setSelectedId(
          (old) => old ?? requested?.id ?? initialPolitician ?? pelosi?.id ?? payload.profiles[0]?.id ?? null
        );
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Unable to load congressional disclosures");
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    setProfileError(null);
    setProfileDetail(null);
    setProfileLoading(true);
    fetch(`/api/dreveal/congress/${encodeURIComponent(selectedId)}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Unable to load politician profile");
        return payload as CongressPoliticianProfile;
      })
      .then((p) => {
        if (!controller.signal.aborted) setProfileDetail(p);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setProfileError(cause instanceof Error ? cause.message : "Unable to load politician profile");
      })
      .finally(() => {
        if (!controller.signal.aborted) setProfileLoading(false);
      });
    return () => controller.abort();
  }, [selectedId, refresh]);

  const parties = useMemo(
    () =>
      [
        ...new Set(
          (snapshot?.profiles ?? [])
            .map((profile) => profile.party)
            .filter((value): value is string => Boolean(value))
        )
      ].sort(),
    [snapshot]
  );
  const chambers = useMemo(
    () =>
      [
        ...new Set(
          (snapshot?.profiles ?? [])
            .map((profile) => profile.chamber)
            .filter((value): value is string => Boolean(value))
        )
      ].sort(),
    [snapshot]
  );
  const filteredProfiles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return (snapshot?.profiles ?? []).filter((profile) => {
      if (normalized && !`${profile.fullName} ${profile.state ?? ""}`.toLowerCase().includes(normalized))
        return false;
      if (party && profile.party !== party) return false;
      if (chamber && profile.chamber !== chamber) return false;
      return true;
    });
  }, [snapshot, query, party, chamber]);
  const selectedSummary =
    snapshot?.profiles.find((profile) => profile.id === selectedId) ?? filteredProfiles[0] ?? null;
  const selected =
    profileDetail?.id === selectedId
      ? profileDetail
      : selectedSummary?.id === selectedId
        ? selectedSummary
        : null;
  const featured = useMemo(() => {
    if (!snapshot) return [];
    const known = famousNames
      .map((name) =>
        snapshot.profiles.find((profile) => profile.fullName.toLowerCase().includes(name.toLowerCase()))
      )
      .filter((profile): profile is CongressPoliticianProfile => Boolean(profile));
    return [
      ...new Map([...known, ...snapshot.profiles].map((profile) => [profile.id, profile])).values()
    ].slice(0, 6);
  }, [snapshot]);

  return (
    <section className="feature-page congress-page">
      <div className="feature-hero congress-hero">
        <div>
          <div className="eyebrow">D‑POLITICIANS · PUBLIC DISCLOSURE INTELLIGENCE</div>
          <h1>
            Congress <em>· disclosures</em>
          </h1>
          <p>
            Explore who traded, what they disclosed, and where congressional activity intersects the
            market—using D‑REVEAL as the transaction record.
          </p>
        </div>
        <div className="capitol-dial">
          <span>{snapshot?.meta.politicianCount ?? "—"}</span>
          <small>
            ACTIVE MEMBERS
            <br />
            IN D‑REVEAL
          </small>
        </div>
      </div>

      <div className="stats-row congress-stats">
        <div className="stat">
          <span>Disclosures</span>
          <strong>{snapshot?.meta.disclosureCount ?? "—"}</strong>
          <small>D‑REVEAL records</small>
        </div>
        <div className="stat">
          <span>35-day tape tickers</span>
          <strong>{snapshot?.meta.tickerCount ?? "—"}</strong>
          <small>latest disclosure feed</small>
        </div>
        <div className="stat">
          <span>Disclosed midpoint</span>
          <strong>{snapshot ? formatValue(snapshot.meta.disclosedValue) : "—"}</strong>
          <small>range midpoint, not profit</small>
        </div>
        <div className="stat">
          <span>Buy / sell split</span>
          <strong>{snapshot ? `${snapshot.meta.buyCount} / ${snapshot.meta.sellCount}` : "—"}</strong>
          <small>classified transactions</small>
        </div>
      </div>

      {error ? (
        <div className="feature-error" role="alert">
          {error}
        </div>
      ) : null}
      {snapshot && snapshot.profiles.length < snapshot.meta.politicianCount && (
        <div className="feature-error" role="alert">
          Loaded {snapshot.profiles.length} of {snapshot.meta.politicianCount} active members. The directory
          may be incomplete.
        </div>
      )}
      {!snapshot && !error ? (
        <div className="feature-loading">
          <i />
          Indexing D‑REVEAL congressional disclosures…
        </div>
      ) : null}

      {snapshot ? (
        <>
          <div className="featured-politicians" aria-label="Featured politicians">
            <span>QUICK LOOK</span>
            {featured.map((profile) => (
              <button
                key={profile.id}
                className={selected?.id === profile.id ? "selected" : ""}
                onClick={() => setSelectedId(profile.id)}
              >
                <PoliticianAvatar profile={profile} />
                <span>
                  {profile.fullName}
                  <small>{profile.tradeCount} disclosures</small>
                </span>
              </button>
            ))}
          </div>

          <div className="congress-layout">
            <div className="panel congress-directory">
              <div className="panel-heading">
                <div>
                  <span>POLITICIAN INDEX</span>
                  <h2>Follow the names behind the filings</h2>
                </div>
                <small>{filteredProfiles.length} shown</small>
              </div>
              <div className="congress-filters">
                <label>
                  <span>Search</span>
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Nancy Pelosi…"
                  />
                </label>
                <label>
                  <span>Party</span>
                  <select value={party} onChange={(event) => setParty(event.target.value)}>
                    <option value="">All parties</option>
                    {parties.map((value) => (
                      <option value={value} key={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Chamber</span>
                  <select value={chamber} onChange={(event) => setChamber(event.target.value)}>
                    <option value="">All chambers</option>
                    {chambers.map((value) => (
                      <option value={value} key={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="politician-list">
                {filteredProfiles.map((profile, index) => (
                  <button
                    key={profile.id}
                    className={selected?.id === profile.id ? "selected" : ""}
                    onClick={() => setSelectedId(profile.id)}
                  >
                    <span className="rank">{String(index + 1).padStart(2, "0")}</span>
                    <PoliticianAvatar profile={profile} />
                    <span className="politician-name">
                      <strong>{profile.fullName}</strong>
                      <small>{identityLine(profile)}</small>
                    </span>
                    <span className="politician-volume">
                      <strong>{profile.tradeCount} records</strong>
                      <small>{profile.latestTradeDate || "No filing date"}</small>
                    </span>
                  </button>
                ))}
                {!filteredProfiles.length ? (
                  <div className="empty-results">No politicians match these filters.</div>
                ) : null}
              </div>
            </div>

            <aside className="panel congress-profile">
              {profileError && (
                <div className="feature-error" role="alert">
                  {profileError} Full history unavailable.
                </div>
              )}
              {selected ? (
                <PoliticianProfile
                  profile={selected}
                  loading={profileLoading}
                  activeInsiderTickers={activeInsiderTickers}
                  onOpenSignal={onOpenSignal}
                />
              ) : (
                <p className="muted">Select a politician.</p>
              )}
            </aside>
          </div>
        </>
      ) : null}
    </section>
  );
}

function PoliticianProfile({
  profile,
  loading,
  activeInsiderTickers,
  onOpenSignal
}: {
  profile: CongressPoliticianProfile;
  loading: boolean;
  activeInsiderTickers: ReadonlySet<string>;
  onOpenSignal: (ticker: string) => void;
}) {
  const [expanded, toggle] = useState(false);
  const hasActiveConvergence = (ticker: CongressPoliticianProfile["tickers"][number]) =>
    ticker.buyCount > 0 && activeInsiderTickers.has(ticker.ticker.toUpperCase());
  const convergenceCount = profile.tickers.filter(hasActiveConvergence).length;
  const visibleTickers = [...profile.tickers]
    .sort((left, right) => Number(hasActiveConvergence(right)) - Number(hasActiveConvergence(left)))
    .slice(0, expanded ? undefined : 12);
  return (
    <>
      <div className="profile-identity">
        <PoliticianAvatar profile={profile} large />
        <div>
          <span>SELECTED DISCLOSURE RECORD</span>
          <h2>{profile.fullName}</h2>
          <p>{identityLine(profile)}</p>
        </div>
      </div>
      <div className="profile-metrics">
        <div>
          <span>Disclosures</span>
          <strong>{profile.tradeCount}</strong>
        </div>
        <div>
          <span>Buy / sell</span>
          <strong>
            {profile.buyCount} / {profile.sellCount}
          </strong>
        </div>
        <div>
          <span>Midpoint</span>
          <strong>{formatValue(profile.disclosedValue)}</strong>
        </div>
        <div>
          <span>Latest</span>
          <strong>{profile.latestTradeDate}</strong>
        </div>
      </div>

      {loading ? (
        <div className="profile-inline-loading">
          <i />
          Loading full history · initial summary covers recent trades only…
        </div>
      ) : null}
      <div className="profile-section-heading">
        <span>MARKET FOOTPRINT</span>
        <small>
          {convergenceCount} historical overlap{convergenceCount === 1 ? "" : "s"} · Signal DNA opens for
          green cards
        </small>
      </div>
      <div className="politician-tickers">
        {visibleTickers.map((ticker) => {
          const hasActiveInsiderPurchase = activeInsiderTickers.has(ticker.ticker.toUpperCase());
          const hasConvergence = hasActiveConvergence(ticker);
          const inactiveTitle = hasActiveInsiderPurchase
            ? "This member has no purchase for the ticker, so it is not a purchase convergence"
            : "No open-market insider purchase in the current 35-day D-Insider universe";
          const inactiveLabel = hasActiveInsiderPurchase
            ? "NO CONVERGENCE · NO CONGRESS PURCHASE"
            : "CONGRESS ONLY · NO ACTIVE D-INSIDER PURCHASE";
          return (
            <button
              key={ticker.ticker}
              className={hasConvergence ? "has-convergence" : "congress-only"}
              aria-disabled={!hasConvergence}
              title={hasConvergence ? "Open the active D-Insider signal" : inactiveTitle}
              onClick={() => {
                if (hasConvergence) onOpenSignal(ticker.ticker);
              }}
            >
              <strong>{ticker.ticker}</strong>
              <span>{formatValue(ticker.disclosedValue)}</span>
              <small>
                {ticker.buyCount} buys · {ticker.sellCount} sales · {ticker.tradeCount} disclosure
                {ticker.tradeCount === 1 ? "" : "s"} · {ticker.latestTradeDate} ·{" "}
                {transactionLabel(ticker.latestTransactionType)}
                {ticker.latestGainLossPercent !== undefined
                  ? ` · ${ticker.latestGainLossPercent >= 0 ? "+" : ""}${ticker.latestGainLossPercent.toFixed(1)}%`
                  : ""}
              </small>
              <em>{hasConvergence ? "PURCHASE HISTORY · OPEN SIGNAL DNA →" : inactiveLabel}</em>
            </button>
          );
        })}
      </div>
      {profile.tickers.length > 12 && (
        <button className="refresh" onClick={() => toggle(!expanded)}>
          {expanded ? "Show fewer" : `All ${profile.tickers.length} tickers`}
        </button>
      )}
      {!profile.tickers.length && !loading ? (
        <div className="empty-results">No ticker history is available for this profile.</div>
      ) : null}

      <div className="profile-section-heading">
        <span>RECENT DISCLOSURE TAPE</span>
        <small>D‑REVEAL transaction records</small>
      </div>
      <div className="politician-tape">
        {profile.latestTrades.slice(0, 8).map((trade) => (
          <TradeTapeRow key={trade.id} trade={trade} />
        ))}
      </div>
      <p className="congress-note">
        Dollar figures use the midpoint of the publicly reported range. Gain/loss uses D‑REVEAL’s available
        trade-price and current-price comparison. Realized profit is unknown.
      </p>
    </>
  );
}

function TradeTapeRow({ trade }: { trade: PoliticianTrade }) {
  const type = transactionLabel(trade.transactionType);
  const side =
    trade.transactionType?.toUpperCase() === "S" ||
    type.toLowerCase().includes("sale") ||
    type.toLowerCase().includes("sell")
      ? "sale"
      : "purchase";
  const range =
    trade.amountMin !== undefined && trade.amountMax !== undefined
      ? `${formatValue(trade.amountMin)}–${formatValue(trade.amountMax)}`
      : "Reported range unavailable";
  return (
    <div className="tape-row">
      <i className={side} />
      <strong>{trade.ticker}</strong>
      <span>
        {type}
        <small>
          {[trade.owner, trade.assetName ?? trade.assetType].filter(Boolean).join(" · ") || "Reported asset"}
        </small>
      </span>
      <b title={range}>{trade.amountMid === undefined ? "—" : formatValue(trade.amountMid)}</b>
      <em
        className={
          trade.gainLossPercent === undefined
            ? "forming"
            : trade.gainLossPercent >= 0
              ? "positive"
              : "negative"
        }
      >
        {trade.gainLossPercent === undefined
          ? "—"
          : `${trade.gainLossPercent >= 0 ? "+" : ""}${trade.gainLossPercent.toFixed(1)}%`}
      </em>
      <time>{trade.transactionDate}</time>
    </div>
  );
}

function PoliticianAvatar({
  profile,
  large = false
}: {
  profile: CongressPoliticianProfile;
  large?: boolean;
}) {
  return profile.photoUrl ? (
    <img
      className={large ? "politician-avatar large" : "politician-avatar"}
      src={profile.photoUrl}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  ) : (
    <i className={large ? "politician-avatar fallback large" : "politician-avatar fallback"}>
      {initials(profile.fullName)}
    </i>
  );
}
