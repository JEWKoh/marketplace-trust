import type { Metadata } from "next";
import { SearchView } from "../../features/browse";
import { getMarketplaceClient } from "../../server/marketplace";
import type { RawParams } from "../../shared/lib/search-params";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  return SearchView({ client: getMarketplaceClient(), params: await searchParams });
}
