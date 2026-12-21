import type { ReviewSummary as Summary } from "../../../shared/lib/marketplace-client";
import { percentOf, reviewCountWords } from "../../../shared/lib/review-words";

/**
 * The sentiment summary (F-WEB-17): the share positive with the number of reviews, a note when there are fewer than 5, and
 * the note that the label comes from a model with no neutral class.
 */
export function ReviewSummary({ summary }: { summary: Summary }) {
  if (summary.count === 0 || summary.positiveShare === undefined) return <p className="muted">No reviews yet</p>;
  return (
    <div className="review-summary">
      <p>
        <strong>{`Share positive: ${percentOf(summary.positiveShare)} (${reviewCountWords(summary.count)})`}</strong>
      </p>
      {summary.averageStars === undefined ? null : <p>{`Average rating: ${summary.averageStars.toFixed(1)} of 5 stars`}</p>}
      {summary.fewReviews ? <p className="muted">There are fewer than 5 reviews, so the share can change a lot with one new review.</p> : null}
      <p className="muted">The label on each review comes from a model. The model has no neutral class, so a review is positive, mixed or negative.</p>
    </div>
  );
}
