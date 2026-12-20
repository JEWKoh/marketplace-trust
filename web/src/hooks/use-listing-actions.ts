"use client";

import { listingDetail } from "../../../contracts/catalog/listing-fields";
import { errorBodySchema } from "../../../contracts/errors";
import type { CreateListingInput, ListingDetail, UpdateListingInput } from "../shared/lib/marketplace-client";

export type ListingResult = { ok: true; listing: ListingDetail } | { ok: false; message: string };

/** Shown for a network failure and for any answer that is not one of our error bodies. Never text from the answer. */
export const listingsUnavailableMessage = "Listings are not available right now. Try again later.";

async function send(method: "POST" | "PATCH", path: string, body?: unknown): Promise<ListingResult> {
  try {
    const response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json: unknown = await response.json();
    if (response.ok) {
      const listing = listingDetail.safeParse(json);
      return listing.success ? { ok: true, listing: listing.data } : { ok: false, message: listingsUnavailableMessage };
    }
    const refusal = errorBodySchema.safeParse(json);
    return { ok: false, message: refusal.success ? refusal.data.error.message : listingsUnavailableMessage };
  } catch {
    return { ok: false, message: listingsUnavailableMessage };
  }
}

/**
 * Calls the web route handlers of the sell feature (F-WEB-07, F-WEB-08). The listing is changed by catalog, so the
 * browser keeps no copy of it: the page is loaded again to show the new state.
 */
export function useListingActions() {
  return {
    create: (input: CreateListingInput) => send("POST", "/api/listings", input),
    update: (id: string, patch: UpdateListingInput) => send("PATCH", `/api/listings/${id}`, patch),
    archive: (id: string) => send("POST", `/api/listings/${id}/archive`),
  };
}
