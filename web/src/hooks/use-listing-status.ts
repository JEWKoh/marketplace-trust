"use client";

import { useQuery } from "@tanstack/react-query";
import { listingDetail } from "../../../contracts/catalog/listing-fields";
import type { ListingDetail } from "../shared/lib/marketplace-client";
import { queryKeys } from "./query-keys";

/** How often an owned item that is still pending is read again (F-WEB-11, SPEC.md section 10). */
export const statusPollMs = 5000;

export type ItemStatus = { status: ListingDetail["status"]; holdReason: string | null };

async function load(id: string): Promise<ItemStatus> {
  const response = await fetch(`/api/listings/${id}`, { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error("status unavailable");
  const { status, holdReason } = listingDetail.parse(await response.json());
  return { status, holdReason };
}

/**
 * The status of one own listing. It is read from the web route every 5 seconds while it is pending and never again
 * after it changes. The answer lives in the TanStack Query cache only, not in Zustand or useState (NF-ST-02).
 */
export function useListingStatus(id: string, initial: ItemStatus) {
  return useQuery({
    queryKey: queryKeys.ownedItemStatus.one(id),
    queryFn: () => load(id),
    // The page already holds the first value, so the first read comes one interval later.
    initialData: initial,
    initialDataUpdatedAt: Date.now(),
    staleTime: statusPollMs,
    refetchInterval: (query) => (query.state.data?.status === "pending" ? statusPollMs : false),
  });
}
