import { notFound } from "next/navigation";
import { ProductView } from "../../../features/product";
import { getMarketplaceClient } from "../../../server/marketplace";
import { getRequestCookie } from "../../../server/session";
import { parseUuidParam } from "../../../shared/lib/route-params";

/** The listing id is checked here. The visitor's cookie lets catalog show an unpublished listing to its owner only. */
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listingId = parseUuidParam(id);
  if (listingId === null) notFound();
  return ProductView({ client: getMarketplaceClient(), id: listingId, cookie: await getRequestCookie() });
}
