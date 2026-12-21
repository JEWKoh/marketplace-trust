import type { Metadata } from "next";
import { InboxView } from "../../features/community";
import { getMarketplaceClient } from "../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../server/session";
import { parseSearchParams, type RawParams } from "../../shared/lib/search-params";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return InboxView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), page: query.page ?? 1 });
}
