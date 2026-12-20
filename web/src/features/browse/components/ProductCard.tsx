import Link from "next/link";
import { formatPrice } from "../../../shared/lib/format-price";

type Props = {
  id: string;
  title: string;
  priceCents: number;
  sellerName: string;
  pictureKey: string;
  pictureAlt: string;
  rating: { average: number; count: number } | null;
};

function ratingText(rating: Props["rating"]): string {
  if (rating === null || rating.count === 0) return "No reviews yet";
  return `${rating.average.toFixed(1)} out of 5, ${rating.count} ${rating.count === 1 ? "review" : "reviews"}`;
}

/** Only the title is a link. There is no card-wide click target that would hide the focus ring. */
export function ProductCard({ id, title, priceCents, sellerName, pictureKey, pictureAlt, rating }: Props) {
  return (
    <article className="product-card">
      <img src={`/pictures/${pictureKey}.svg`} alt={pictureAlt} width={320} height={240} className="card-picture" />
      <h3>
        <Link href={`/p/${id}`}>{title}</Link>
      </h3>
      <p className="price">{formatPrice(priceCents)}</p>
      <p>{sellerName}</p>
      <p className="muted">{ratingText(rating)}</p>
    </article>
  );
}
