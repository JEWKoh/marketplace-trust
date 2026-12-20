import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SellerProfileView } from "../../../features/browse";
import { getMarketplaceClient } from "../../../server/marketplace";
import { parseSearchParams, type RawParams } from "../../../shared/lib/search-params";

export const metadata: Metadata = { title: "Seller" };

/** Seller ids come from identity. This is the shape of those ids, and nothing else reaches catalog (NF-ZT-08). */
const sellerIdText = /^[A-Za-z0-9_-]{1,64}$/;

export default async function SellerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<RawParams> }) {
  const { id } = await params;
  if (!sellerIdText.test(id)) notFound();
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return SellerProfileView({ client: getMarketplaceClient(), sellerId: id, page: query.page ?? 1 });
}
