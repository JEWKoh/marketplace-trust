import type { Metadata } from "next";
import { DashboardListingsView } from "../../features/sell";
import { getMarketplaceClient } from "../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../server/session";
import { parseSearchParams, type RawParams } from "../../shared/lib/search-params";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return DashboardListingsView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), page: query.page ?? 1 });
}
