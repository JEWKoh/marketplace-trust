import type { Metadata } from "next";
import { ModerationQueueView } from "../../features/moderation";
import { getMarketplaceClient } from "../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../server/session";
import { parseSearchParams, type RawParams } from "../../shared/lib/search-params";

export const metadata: Metadata = { title: "Moderation queue" };

export default async function ModerationPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return ModerationQueueView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), page: query.page ?? 1 });
}
