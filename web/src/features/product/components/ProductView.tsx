import Link from "next/link";
import { formatPrice } from "../../../shared/lib/format-price";
import { altOf, holdReasonWords } from "../../../shared/lib/listing-words";
import type { CatalogClient, ReviewsClient } from "../../../shared/lib/marketplace-client";
import { MessageSellerSection, ReviewsSection } from "../../community";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { ListingStatusChip } from "../../../shared/ui/ListingStatusChip";
import { problemView } from "../../../shared/ui/ResultProblem";
import { AddToCartButton } from "./AddToCartButton";

type Props = { client: CatalogClient & ReviewsClient; id: string; cookie?: string };

/**
 * The product page (F-WEB-05). A listing that the visitor may not see is the not-found page: catalog answers
 * E_NOT_FOUND for it, and the owner's cookie lets the owner see it with its status in words.
 */
export async function ProductView({ client, id, cookie }: Props) {
  const retry = `/p/${id}`;
  const [found, pictures] = await Promise.all([client.getListing(id, cookie), client.getPictures()]);
  if (found.kind !== "ok") return problemView(found, retry);
  if (pictures.kind !== "ok") return problemView(pictures, retry);
  const listing = found.data;
  const buyable = listing.status === "published" && !listing.archived;
  const reason = holdReasonWords(listing.holdReason);
  // Async views are called, not rendered as elements, so that every page tree is synchronous below this call.
  const reviews = buyable ? await ReviewsSection({ client, listingId: listing.id, cookie }) : null;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: listing.categoryName, href: `/c/${listing.categorySlug}` }, { label: listing.title }]} />
      <div className="product-layout">
        <img src={`/pictures/${listing.pictureKey}.svg`} alt={altOf(pictures.data.pictures, listing.pictureKey, listing.title)} width={320} height={240} className="product-picture" />
        <div>
          <h1>{listing.title}</h1>
          <p className="price">{formatPrice(listing.priceCents)}</p>
          {listing.status !== "published" || listing.archived ? (
            <div className="owner-status">
              {listing.status !== "published" ? <ListingStatusChip status={listing.status} /> : null}
              {listing.archived ? <p>Archived</p> : null}
              {reason === null ? null : <p>{reason}</p>}
            </div>
          ) : null}
          <p>
            Sold by <Link href={`/s/${listing.sellerId}`}>{listing.sellerName}</Link>
          </p>
          <p className="description">{listing.description}</p>
          {buyable ? <AddToCartButton listingId={listing.id} title={listing.title} /> : null}
          {buyable ? <MessageSellerSection listingId={listing.id} signedIn={cookie !== undefined} /> : null}
        </div>
      </div>
      {reviews}
    </>
  );
}
