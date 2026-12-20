"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { MarketplaceClient } from "./marketplace-client";

const MarketplaceClientContext = createContext<MarketplaceClient | null>(null);

export function MarketplaceClientProvider({ client, children }: { client: MarketplaceClient; children: ReactNode }) {
  return <MarketplaceClientContext.Provider value={client}>{children}</MarketplaceClientContext.Provider>;
}

export function useMarketplaceClient(): MarketplaceClient {
  const client = useContext(MarketplaceClientContext);
  if (client === null) throw new Error("MarketplaceClientProvider is missing above this component");
  return client;
}
