import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditListingView } from "../../../features/sell";
import { getMarketplaceClient } from "../../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../../server/session";
import { parseUuidParam } from "../../../shared/lib/route-params";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const listingId = parseUuidParam((await params).id);
  if (listingId === null) notFound();
  return EditListingView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), id: listingId });
}
