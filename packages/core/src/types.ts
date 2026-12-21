export type DRevealCountry = "US" | "CA" | "GB" | string;

export interface InsiderTrade {
  id: string;
  ticker: string;
  companyName: string;
  exchange?: string | undefined;
  country: DRevealCountry;
  filingDate: string;
  transactionDate: string;
  transactionCode?: string | undefined;
  transactionType?: string | undefined;
  insiderName: string;
  insiderCik?: string | undefined;
  roles?: string[];
  role?: string | undefined;
  isOfficer?: boolean | undefined;
  shares?: number | undefined;
  pricePerShare?: number | undefined;
  totalValue?: number | undefined;
  sourceUrl?: string | undefined;
  raw: Readonly<Record<string, unknown>>;
}

export interface ClusterEvent {
  id: string;
  ticker: string;
  companyName: string;
  country: DRevealCountry;
  filingDate: string;
  insiderCount: number;
  totalValue?: number | undefined;
  raw: Readonly<Record<string, unknown>>;
}

export interface OhlcvCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CursorPage<T> {
  data: T[];
  nextCursor: string | null;
  perPage?: number;
}

export interface InsiderTradeFilters {
  ticker?: string;
  country?: DRevealCountry;
  transaction?: string;
  from?: string;
  to?: string;
  minValue?: number;
  clustersOnly?: boolean;
  limit?: number;
  cursor?: string;
}

export interface ClusterFilters {
  ticker?: string;
  country?: DRevealCountry;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
}

export interface PoliticianIdentity {
  id: string;
  fullName: string;
  bioguideId?: string | undefined;
  party?: string | undefined;
  chamber?: string | undefined;
  state?: string | undefined;
  district?: string | undefined;
  photoUrl?: string | undefined;
}

export interface PoliticianMember extends PoliticianIdentity {
  totalFilings: number;
  lastFilingDate?: string | undefined;
}

export interface PoliticianMemberFilters {
  search?: string;
  party?: string;
  state?: string;
  chamber?: string;
  sort?: "total_filings" | "last_filing_date" | "name";
  active?: boolean;
  limit?: number;
  cursor?: string;
}

export interface PoliticianProfile extends PoliticianMember {
  stats: {
    totalFilings: number;
    totalAcquisitions: number;
    totalDispositions: number;
    totalVolume: number;
  };
  topTickers: Array<{ ticker: string; filingCount: number }>;
}

export interface PoliticianActivityStats {
  totalPoliticians: number;
  activePoliticians: number;
  totalFilings: number;
  recentFilings: number;
  totalAcquisitions: number;
  totalDispositions: number;
  totalVolumeUsd: number;
}

export interface PoliticianTrade {
  id: string;
  ticker: string;
  transactionType?: string | undefined;
  transactionDate: string;
  amountMid?: number | undefined;
  amountMin?: number | undefined;
  amountMax?: number | undefined;
  assetName?: string | undefined;
  assetType?: string | undefined;
  owner?: string | undefined;
  reportDate?: string | undefined;
  priceAtTrade?: number | undefined;
  currentPrice?: number | undefined;
  gainLossPercent?: number | undefined;
  description?: string | undefined;
  politician: PoliticianIdentity;
  raw: Readonly<Record<string, unknown>>;
}

export interface PoliticianTradeFilters {
  ticker?: string;
  politician?: string;
  party?: string;
  state?: string;
  chamber?: string;
  type?: string;
  assetType?: string;
  from?: string;
  to?: string;
  minAmount?: number;
  limit?: number;
  cursor?: string;
}

export interface ConvergenceSignal {
  closest: {
    insider: InsiderTrade;
    purchase: PoliticianTrade;
    gap: number;
    knownOn: string | null;
    disclosureGap: number | null;
    laterSale: PoliticianTrade | null;
  } | null;
  coverage: "available" | "unavailable";
  proximity: string;
  insiderCount: number;
  memberCount: number;
  representative: InsiderTrade;
  ticker: string;
  companyName: string;
  country: DRevealCountry;
  insiderTradeCount: number;
  politicianTradeCount: number;
  insiderValue: number;
  politicianValue: number;
  insiderNames: string[];
  politicianNames: string[];
  politicianDetails: ConvergencePolitician[];
  parties: string[];
  latestInsiderFiling: string;
  latestPoliticianTrade: string | null;
}

export interface ConvergencePolitician {
  id: string;
  fullName: string;
  party?: string | undefined;
  chamber?: string | undefined;
  state?: string | undefined;
  tradeCount: number;
  disclosedValue: number;
  latestTradeDate: string;
  latestTransactionType?: string | undefined;
}

export interface CongressTickerActivity {
  ticker: string;
  tradeCount: number;
  buyCount: number;
  sellCount: number;
  disclosedValue: number;
  latestTradeDate: string;
  latestTransactionType?: string | undefined;
  latestGainLossPercent?: number | undefined;
}

export interface CongressPoliticianProfile {
  id: string;
  fullName: string;
  bioguideId?: string | undefined;
  party?: string | undefined;
  chamber?: string | undefined;
  state?: string | undefined;
  district?: string | undefined;
  photoUrl?: string | undefined;
  tradeCount: number;
  buyCount: number;
  sellCount: number;
  disclosedValue: number;
  latestTradeDate: string;
  tickers: CongressTickerActivity[];
  latestTrades: PoliticianTrade[];
}

export interface CongressSnapshot {
  profiles: CongressPoliticianProfile[];
  meta: {
    disclosureCount: number;
    politicianCount: number;
    tickerCount: number;
    buyCount: number;
    sellCount: number;
    disclosedValue: number;
    dateFrom: string | null;
    dateTo: string | null;
  };
}

export interface ReactionOutcome {
  horizon: number;
  startDate: string;
  endDate: string | null;
  status: "complete" | "pending" | "insufficient";
  benchmarkPercent: number | null;
  excessPercent: number | null;
  startClose: number | null;
  endClose: number | null;
  returnPercent: number | null;
}

export interface DisclosureReaction {
  eventId: string;
  ticker: string;
  filingDate: string;
  outcomes: ReactionOutcome[];
}
