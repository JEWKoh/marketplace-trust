import type { Metadata } from "next";
import { OrderHistoryView } from "../../features/orders";
import { getMarketplaceClient } from "../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../server/session";
import { parseSearchParams, type RawParams } from "../../shared/lib/search-params";

export const metadata: Metadata = { title: "Your orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return OrderHistoryView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), page: query.page ?? 1 });
}
