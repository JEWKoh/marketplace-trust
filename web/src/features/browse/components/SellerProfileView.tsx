import { notFound } from "next/navigation";
import type { CatalogClient, ReviewsClient } from "../../../shared/lib/marketplace-client";
import { SellerReviewSummary } from "../../community";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { ProductGrid } from "./ProductGrid";

type Props = { client: CatalogClient & ReviewsClient; sellerId: string; page: number };

/**
 * A seller profile (F-WEB-06). Catalog has no seller lookup, so the name comes from the seller's published
 * listings. A seller with none gives the not-found page.
 */
export async function SellerProfileView({ client, sellerId, page }: Props) {
  const retry = `/s/${sellerId}`;
  const [listings, pictures] = await Promise.all([client.getSellerListings(sellerId, page), client.getPictures()]);
  if (listings.kind !== "ok") return problemView(listings, retry);
  if (pictures.kind !== "ok") return problemView(pictures, retry);
  const reviews = await SellerReviewSummary({ client, sellerId });
  const name = listings.data.items[0]?.sellerName;
  if (name === undefined) notFound();
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: name }]} />
      <h1>{name}</h1>
      {reviews}
      <h2>Listings</h2>
      <ProductGrid items={listings.data.items} pictures={pictures.data.pictures} />
      <Pagination page={listings.data.page} pageSize={listings.data.pageSize} total={listings.data.total} hrefFor={(number) => (number === 1 ? retry : `${retry}?page=${number}`)} />
    </>
  );
}
