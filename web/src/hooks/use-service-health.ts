"use client";

import { useQuery } from "@tanstack/react-query";
import { useMarketplaceClient } from "../shared/lib/marketplace-client-context";
import type { ServiceName } from "../shared/lib/marketplace-client";
import { queryKeys } from "./query-keys";

/** Health of one service, through the MarketplaceClient from the nearest provider. */
export function useServiceHealth(service: ServiceName) {
  const client = useMarketplaceClient();
  return useQuery({ queryKey: queryKeys.serviceHealth.one(service), queryFn: () => client.getServiceHealth(service) });
}
