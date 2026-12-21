import type { Metadata } from "next";
import { AuditLogView } from "../../../features/moderation";
import { getMarketplaceClient } from "../../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../../server/session";
import { parseSearchParams, type RawParams } from "../../../shared/lib/search-params";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return AuditLogView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie(), page: query.page ?? 1 });
}
