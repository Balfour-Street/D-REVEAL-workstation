export interface TradeFilters {
  ticker: string;
  country: string;
  minValue: string;
  clustersOnly: boolean;
}

export const emptyTradeFilters: TradeFilters = {
  ticker: "",
  country: "",
  minValue: "",
  clustersOnly: false
};

interface FilterPanelProps {
  value: TradeFilters;
  loading: boolean;
  onChange: (filters: TradeFilters) => void;
  onApply: () => void;
  onClear: () => void;
}

export function FilterPanel({ value, loading, onChange, onApply, onClear }: FilterPanelProps) {
  return (
    <div className="filter-panel" aria-label="Trade filters">
      <label>
        Ticker
        <input
          value={value.ticker}
          onChange={(event) => onChange({ ...value, ticker: event.target.value.toUpperCase() })}
          placeholder="e.g. AAPL"
          maxLength={12}
        />
      </label>
      <label>
        Country
        <select
          value={value.country}
          onChange={(event) => onChange({ ...value, country: event.target.value })}
        >
          <option value="">All countries</option>
          <option value="US">United States</option>
          <option value="CA">Canada</option>
          <option value="GB">United Kingdom</option>
        </select>
      </label>
      <div className="locked-filter">
        <span>Transaction</span>
        <strong>Purchase · P</strong>
      </div>
      <label>
        Minimum value
        <input
          value={value.minValue}
          onChange={(event) => onChange({ ...value, minValue: event.target.value.replace(/[^0-9]/g, "") })}
          inputMode="numeric"
          placeholder="$0"
        />
      </label>
      <label className="filter-check">
        <input
          type="checkbox"
          checked={value.clustersOnly}
          onChange={(event) => onChange({ ...value, clustersOnly: event.target.checked })}
        />
        Cluster events only
      </label>
      <div className="filter-actions">
        <button className="quiet-action" onClick={onClear} type="button">
          Clear
        </button>
        <button className="primary-action compact" onClick={onApply} disabled={loading} type="button">
          {loading ? "Filtering…" : "Apply filters"}
        </button>
      </div>
    </div>
  );
}
