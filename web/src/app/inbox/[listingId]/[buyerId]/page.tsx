import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ThreadView } from "../../../../features/community";
import { getMarketplaceClient } from "../../../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../../../server/session";
import { userIdField } from "../../../../shared/lib/community-fields";
import { parseUuidParam } from "../../../../shared/lib/route-params";
import { parseSearchParams, type RawParams } from "../../../../shared/lib/search-params";

export const metadata: Metadata = { title: "Conversation" };

type Props = { params: Promise<{ listingId: string; buyerId: string }>; searchParams: Promise<RawParams> };

/** Both ids are checked here (NF-ZT-08). Community answers E_NOT_FOUND for a thread that the visitor does not see. */
export default async function ThreadPage({ params, searchParams }: Props) {
  const raw = await params;
  const listingId = parseUuidParam(raw.listingId);
  const buyerId = userIdField.safeParse(raw.buyerId);
  if (listingId === null || !buyerId.success) notFound();
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return ThreadView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), listingId, buyerId: buyerId.data, page: query.page ?? 1 });
}
