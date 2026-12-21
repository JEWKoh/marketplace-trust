import type { Review } from "../../../shared/lib/marketplace-client";
import { sentimentWords } from "../../../shared/lib/review-words";
import { dayOf } from "../../../shared/lib/order-words";

const chipOf = { positive: "chip-allow", mixed: "chip-flag", negative: "chip-block" } as const;

/** The published reviews of a listing as plain text. A label never hides a review (F-WEB-05, F-COM-05 R2). React escapes the text (NF-SEC-04). */
export function ReviewList({ reviews }: { reviews: readonly Review[] }) {
  if (reviews.length === 0) return null;
  return (
    <ul className="review-list">
      {reviews.map((review) => (
        <li key={review.id} className="review">
          <p className="message-meta">
            <strong>{review.authorName}</strong> <span>{`${review.stars} of 5 stars`}</span> <span>{dayOf(review.createdAt)}</span>{" "}
            {review.sentimentLabel === null ? null : <span className={`chip ${chipOf[review.sentimentLabel]}`}>{sentimentWords[review.sentimentLabel]}</span>}
          </p>
          <p className="message-text">{review.body}</p>
        </li>
      ))}
    </ul>
  );
}
