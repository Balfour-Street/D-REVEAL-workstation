import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Health, InvestigationResult, Trade } from "../../types";

const defaultQuestion = (ticker?: string) =>
  `What evidence supports and contradicts the current insider signal in ${ticker ?? "this stock"}?`;

export function InvestigatorView({ health, selected }: { health: Health | null; selected: Trade | null }) {
  const providers = useMemo(
    () => (health ? Object.entries(health.providers).filter(([, value]) => value.configured) : []),
    [health]
  );
  const [provider, setProvider] = useState("");
  const [question, setQuestion] = useState(defaultQuestion(selected?.ticker));
  const [webSearch, setWebSearch] = useState(false);
  const [compare, setCompare] = useState("");
  const [other, setOther] = useState<InvestigationResult | null>(null);
  const [parent, setParent] = useState<InvestigationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [archive, setArchive] = useState<
    Pick<InvestigationResult, "id" | "ticker" | "provider" | "created" | "question">[]
  >([]);
  useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json())
      .then((a) => {
        if (Array.isArray(a)) setArchive(a);
      })
      .catch(() => setError("Archive unavailable"));
  }, [loading]);
  async function open(id: string) {
    if (!id) return;
    const r = await fetch("/api/reports/" + id);
    if (!r.ok) {
      setError("Report unavailable");
      return;
    }
    const saved = await r.json();
    setResult(saved);
    setOther(null);
    setParent(saved);
    setQuestion("");
  }

  const [freshness, setFreshness] = useState<"pd" | "pw" | "pm" | "py">("pm");
  const [result, setResult] = useState<InvestigationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!provider && providers[0])
      setProvider(providers.find(([key]) => key === "ollama")?.[0] ?? providers[0][0]);
  }, [provider, providers]);

  useEffect(() => {
    setQuestion(defaultQuestion(selected?.ticker));
    setResult(null);
    setError(null);
    setParent(null);
    setOther(null);
  }, [selected?.ticker]);

  useEffect(() => {
    if (!loading) return;
    setElapsed(0);
    const startedAt = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1_000)), 1_000);
    return () => window.clearInterval(timer);
  }, [loading]);

  const braveReady = Boolean(health?.search.brave.configured);
  const selectedProvider = providers.find(([id]) => id === provider)?.[1];

  const submit = async () => {
    if ((!selected && !parent) || !provider || question.trim().length < 5) return;
    setLoading(true);
    setError(null);
    setOther(null);
    const run = async (name: string) => {
      const response = await fetch("/api/investigate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider: name,
          question: question.trim(),
          ticker: parent?.ticker ?? selected?.ticker,
          tradeId: parent ? (parent.selectedId ?? undefined) : selected?.id,
          parent: parent?.id,
          webSearch: webSearch && braveReady,
          webFreshness: freshness
        })
      });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error || "Investigation failed.");
      return payload as InvestigationResult;
    };
    try {
      const primary = await run(provider);
      setResult(primary);
      if (compare && compare !== provider) setOther(await run(compare));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "The investigation could not be completed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="investigator-page">
      <div className="eyebrow">D‑REVEAL INVESTIGATOR</div>
      <h1>
        Investigator <em>· research archive</em>
      </h1>
      <p>
        D-REVEAL supplies the records. Reports and supporting evidence are saved locally. Check citations
        before relying on a conclusion.
      </p>

      <div className="toolbar">
        <label>
          Saved reports ({archive.length})
          <select
            disabled={loading}
            onChange={(e) => {
              void open(e.target.value).catch(() => setError("Unable to read archive"));
            }}
            value=""
          >
            <option value="">Open a saved report or follow up…</option>
            {archive.map((r) => (
              <option key={r.id} value={r.id}>
                {r.created.slice(0, 10)} · {r.ticker} · {r.provider} · {r.question.slice(0, 90)}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={loading}
          onClick={() => {
            setParent(null);
            setResult(null);
            setOther(null);
            setQuestion(defaultQuestion(selected?.ticker));
          }}
        >
          New investigation
        </button>
      </div>
      <div className="investigator-grid">
        <form
          className="panel investigation-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="form-pair">
            <label>
              Selected ticker
              <input value={parent?.ticker ?? selected?.ticker ?? ""} readOnly />
            </label>
            <label>
              Model provider
              <select
                disabled={loading}
                value={provider}
                onChange={(event) => {
                  setProvider(event.target.value);
                  setCompare("");
                }}
              >
                {providers.map(([name, value]) => (
                  <option key={name} value={name}>
                    {name} · {value.model}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Compare with another provider (optional)
            <select disabled={loading} value={compare} onChange={(e) => setCompare(e.target.value)}>
              <option value="">One report</option>
              {providers
                .filter(([id]) => id !== provider)
                .map(([id, p]) => (
                  <option key={id} value={id}>
                    {id} · {p.model}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {parent ? `Follow up on ${parent.ticker} · ${parent.created.slice(0, 10)}` : "Research question"}
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={2_000}
            />
          </label>

          <div className="research-options">
            <label className={braveReady ? "web-option" : "web-option disabled"}>
              <input
                type="checkbox"
                checked={webSearch && braveReady}
                disabled={!braveReady}
                onChange={(event) => setWebSearch(event.target.checked)}
              />
              <span>
                <strong>Brave web context</strong>
                <small>
                  {braveReady
                    ? "Sends question and symbol to Brave · two searches per report"
                    : "Add BRAVE_SEARCH_API_KEY to enable"}
                </small>
              </span>
            </label>
            <label>
              Search window
              <select
                value={freshness}
                disabled={!webSearch || !braveReady}
                onChange={(event) => setFreshness(event.target.value as typeof freshness)}
              >
                <option value="pd">Past 24 hours</option>
                <option value="pw">Past week</option>
                <option value="pm">Past month</option>
                <option value="py">Past year</option>
              </select>
            </label>
          </div>

          <button
            className="primary-action"
            disabled={(!selected && !parent) || !provider || question.trim().length < 5 || loading}
          >
            {loading ? `Investigating · ${elapsed}s` : "Begin investigation →"}
          </button>
          <div className="form-footnote">
            <span>{selectedProvider?.model ?? "Choose a configured provider"}</span>
            <span>
              Provider receives question, evidence and prior context. Cloud usage may incur charges.
            </span>
          </div>
        </form>

        <div className="panel research-boundary">
          <span>RESEARCH PIPELINE</span>
          <ol>
            <li>Secure D‑REVEAL API lookup</li>
            <li>Deterministic 7/14/28/90-day reactions</li>
            <li>{webSearch && braveReady ? "Brave web evidence" : "Web search disabled"}</li>
            <li>
              {selectedProvider ? `${provider} · ${selectedProvider.model}` : "Provider-neutral synthesis"}
            </li>
            <li>Source-linked Markdown report</li>
          </ol>
          <p>
            The local server uses your D‑REVEAL key to retrieve transaction names, types, shares, dates, and
            amounts. The key never reaches the model or browser; web research explains only the surrounding
            story.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="panel investigation-progress" role="status" aria-live="polite">
          <div>
            <i />
            <span>Investigation running</span>
            <strong>{elapsed}s</strong>
          </div>
          <div className="progress-track">
            <i />
          </div>
          <p>
            Collecting D‑REVEAL history, {webSearch && braveReady ? "retrieving Brave sources, " : ""}and
            asking {provider} to synthesize the report. Deep investigations can take a minute.
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="panel investigation-error" role="alert">
          <span>INVESTIGATION INTERRUPTED</span>
          <strong>{error}</strong>
          <button onClick={() => void submit()}>Try again</button>
        </div>
      ) : null}

      {result && (
        <div className="toolbar">
          <button
            disabled={loading}
            onClick={() => {
              setParent(result);
              setQuestion("");
              window.scrollTo(0, 0);
            }}
          >
            Follow up on {result.ticker}
          </button>
          <button onClick={() => window.print()}>Print / Save PDF</button>
        </div>
      )}
      {result && <InvestigationReport result={result} />}
      {other && <InvestigationReport result={other} />}
    </section>
  );
}

function exportMarkdown(result: InvestigationResult) {
  const body = [
    "# " + result.ticker + " · " + result.provider + " / " + result.model,
    result.created,
    result.question,
    ...result.warnings,
    result.report,
    "## Evidence",
    ...Object.entries(result.evidence).map(([k, v]) => "### " + k + "\n\n    " + JSON.stringify(v))
  ].join("\n\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body], { type: "text/markdown" }));
  link.download = result.ticker + "-" + result.id + ".md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function InvestigationReport({ result }: { result: InvestigationResult }) {
  return (
    <article className="investigation-result">
      <div className="report-heading">
        <div>
          <span>COMPLETED INVESTIGATION</span>
          <h2>{result.ticker} evidence report</h2>
          <p>{result.question}</p>
        </div>
        <button onClick={() => exportMarkdown(result)}>Markdown ↓</button>
        <div className="report-model">
          <strong>{result.provider}</strong>
          <small>{result.model}</small>
        </div>
      </div>
      <div className="report-metrics">
        <div>
          <span>Distinct code P purchases</span>
          <strong>{result.tradeNormalization.distinctTransactionCount}</strong>
          <small>
            {result.tradeNormalization.sourceRecordCount} code-P source records
            {result.tradeNormalization.duplicateRecordCount
              ? ` · ${result.tradeNormalization.duplicateRecordCount} duplicates consolidated`
              : ""}
          </small>
        </div>
        <div>
          <span>Congress records</span>
          <strong>
            {result.coverage.congress === "unavailable" ? "Unavailable" : result.politicianTrades.length}
          </strong>
        </div>
        <div>
          <span>Price candles</span>
          <strong>{result.candles.length}</strong>
        </div>
        <div>
          <span>Web sources</span>
          <strong>{result.search?.sources.length ?? 0}</strong>
        </div>
      </div>
      {result.warnings.map((warning) => (
        <div className="report-warning" key={warning}>
          {warning}
        </div>
      ))}
      <div className="panel report-body">
        <p>
          {new Date(result.created).toLocaleString()} · {result.id.slice(0, 8)}
        </p>
        <ReportMarkdown markdown={result.report} />
        <h3>Evidence index</h3>
        {Object.entries(result.evidence).map(([id, record]) => (
          <details key={id} data-evidence={id}>
            <summary>
              [{id}] {labelFor(record)}
            </summary>
            <pre>{JSON.stringify(record, null, 2)}</pre>
          </details>
        ))}
      </div>
      {result.search?.sources.length ? (
        <section className="report-sources">
          <div className="panel-heading">
            <div>
              <span>BRAVE WEB EVIDENCE</span>
              <h2>Sources used for context</h2>
            </div>
            <small>{result.search.sources.length} sources</small>
          </div>
          <div className="source-grid">
            {result.search.sources.map((source, index) => (
              <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{source.title}</strong>
                  <p>{source.snippet.slice(0, 220)}</p>
                  <small>{source.publishedAt ?? new URL(source.url).hostname}</small>
                </div>
              </a>
            ))}
          </div>
        </section>
      ) : null}
      <p className="research-disclaimer">
        Research support only. This report is evidence synthesis, not personalized investment advice.
      </p>
    </article>
  );
}

function labelFor(value: unknown) {
  const v = value as Record<string, unknown>;
  return (
    String(v.insiderName ?? v.title ?? v.assetName ?? v.name ?? v.benchmark ?? v.ticker ?? "Profile") +
    " " +
    String(v.transactionDate ?? "")
  );
}
function ReportMarkdown({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/).map((line) => line.replace(/\\\|/g, "|"));
  const nodes: ReactNode[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const key = `${index}-${line.slice(0, 16)}`;
    const nextLine = lines[index + 1] ?? "";
    if (isTableRow(line) && isTableSeparator(nextLine)) {
      const headers = parseTableRow(line);
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && isTableRow(lines[index] ?? "")) {
        rows.push(parseTableRow(lines[index] ?? ""));
        index += 1;
      }
      index -= 1;
      nodes.push(
        <div className="report-table-wrap" key={key}>
          <table>
            <thead>
              <tr>
                {headers.map((cell, cellIndex) => (
                  <th key={cellIndex}>{renderInline(cell)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {headers.map((_, cellIndex) => (
                    <td key={cellIndex}>{renderInline(row[cellIndex] ?? "")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    if (!line.trim()) {
      nodes.push(<div className="report-space" key={key} />);
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      nodes.push(
        heading[1]?.length === 1 ? (
          <h2 key={key}>{renderInline(heading[2] ?? "")}</h2>
        ) : (
          <h3 key={key}>{renderInline(heading[2] ?? "")}</h3>
        )
      );
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      nodes.push(
        <div className="report-bullet" key={key}>
          <i /> <span>{renderInline(bullet[1] ?? "")}</span>
        </div>
      );
      continue;
    }
    const numbered = /^(\d+)\.\s+(.+)$/.exec(line);
    if (numbered) {
      nodes.push(
        <div className="report-number" key={key}>
          <i>{numbered[1]}</i>
          <span>{renderInline(numbered[2] ?? "")}</span>
        </div>
      );
      continue;
    }
    nodes.push(<p key={key}>{renderInline(line)}</p>);
  }
  return <div className="report-markdown">{nodes}</div>;
}

const parseTableRow = (line: string): string[] =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
const isTableRow = (line: string): boolean => line.includes("|") && parseTableRow(line).length > 1;
const isTableSeparator = (line: string): boolean =>
  isTableRow(line) && parseTableRow(line).every((cell) => /^:?-{3,}:?$/.test(cell));

function renderInline(value: string): ReactNode[] {
  const tokens = value
    .split(/(\[[A-Z]{2,6}-\d+\]|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g)
    .filter(Boolean);
  return tokens.map((token, index) => {
    if (/^\[[A-Z]{2,6}-\d+\]$/.test(token))
      return (
        <button
          className="source-jump"
          key={index}
          onClick={(e) => {
            const item = e.currentTarget
              .closest("article")
              ?.querySelector<HTMLDetailsElement>(`details[data-evidence="${token.slice(1, -1)}"]`);
            if (item) {
              item.open = true;
              item.querySelector("summary")?.focus();
              item.scrollIntoView({ block: "center" });
            }
          }}
        >
          {token}
        </button>
      );
    const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
    if (link) return <span key={index}>{link[1]}</span>;
    if (token.startsWith("**") && token.endsWith("**"))
      return <strong key={index}>{renderInline(token.slice(2, -2))}</strong>;
    return token;
  });
}
