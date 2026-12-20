import type { ListingPage } from "../../../shared/lib/marketplace-client";
import { altOf } from "../../../shared/lib/listing-words";
import { ProductCard } from "./ProductCard";

type Props = { items: ListingPage["items"]; pictures: readonly { key: string; alt: string }[] };

/** Reviews exist from Part 6 on, so every card says "No reviews yet" until then. */
export function ProductGrid({ items, pictures }: Props) {
  return (
    <ul className="product-grid">
      {items.map((item) => (
        <li key={item.id}>
          <ProductCard
            id={item.id}
            title={item.title}
            priceCents={item.priceCents}
            sellerName={item.sellerName}
            pictureKey={item.pictureKey}
            pictureAlt={altOf(pictures, item.pictureKey, item.title)}
            rating={null}
          />
        </li>
      ))}
    </ul>
  );
}
