import { request } from "@/lib/api";

/** Read-only quote overlay. Trade ledger and manually recorded marks stay intact. */
export type MarketQuote = {
  symbol: string;
  status: "ok" | "unavailable" | "unsupported" | "rate_limited" | "limit_reached";
  price?: string;
  quoted_at?: string;
  retrieved_at?: string;
};
export type MarketPriceListing = {
  configured: boolean;
  provider: string | null;
  refresh_seconds: number;
  message: string;
  quotes: MarketQuote[];
};
export const marketPricesApi = {
  list: () => request<MarketPriceListing>("/api/planning/investments/market-prices"),
};
