import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderDetailView } from "../../../features/orders";
import { getMarketplaceClient } from "../../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../../server/session";
import { parseUuidParam } from "../../../shared/lib/route-params";

export const metadata: Metadata = { title: "Your order" };

/** The order id is checked here. Orders answers E_NOT_FOUND for an order that is not the visitor's. */
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseUuidParam((await params).id);
  if (id === null) notFound();
  return OrderDetailView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), id });
}
