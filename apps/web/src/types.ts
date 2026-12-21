import type {
  InsiderTrade as Trade,
  OhlcvCandle as Candle,
  DisclosureReaction,
  PoliticianTrade
} from "@dreveal/core";
export type {
  InsiderTrade as Trade,
  OhlcvCandle as Candle,
  DisclosureReaction,
  ReactionOutcome,
  PoliticianTrade,
  ConvergenceSignal,
  ConvergencePolitician,
  CongressSnapshot,
  CongressTickerActivity,
  CongressPoliticianProfile
} from "@dreveal/core";
export interface StockEvidence {
  trades: Trade[];
  candles: Candle[];
  reactions: DisclosureReaction[];
  availability?: "active" | "no_active_purchase";
}

export type InvestigationResult = import("@dreveal/research").InvestigationResult & {
  id: string;
  created: string;
  parent: string | null;
};

export interface Health {
  status: string;
  core: { dReveal: { configured: boolean } };
  search: { brave: { configured: boolean } };
  providers: Record<string, { configured: boolean; model: string; capabilities: Record<string, boolean> }>;
}
