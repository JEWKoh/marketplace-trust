import type { Metadata } from "next";
import { SellerOrdersView } from "../../../features/orders";
import { getMarketplaceClient } from "../../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../../server/session";
import { parseSearchParams, type RawParams } from "../../../shared/lib/search-params";

export const metadata: Metadata = { title: "Dashboard orders" };

export default async function DashboardOrdersPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return SellerOrdersView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), page: query.page ?? 1 });
}
