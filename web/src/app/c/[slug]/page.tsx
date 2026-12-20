import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryView } from "../../../features/browse";
import { getMarketplaceClient } from "../../../server/marketplace";
import { parseSearchParams, type RawParams } from "../../../shared/lib/search-params";

export const metadata: Metadata = { title: "Category" };

const slugText = /^[a-z0-9-]{1,40}$/;

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<RawParams> }) {
  const { slug } = await params;
  if (!slugText.test(slug)) notFound();
  const { query } = parseSearchParams({ page: (await searchParams)["page"] });
  return CategoryView({ client: getMarketplaceClient(), slug, page: query.page ?? 1 });
}
