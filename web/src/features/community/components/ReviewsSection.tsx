import type { ReviewsClient } from "../../../shared/lib/marketplace-client";
import { ReviewForm } from "./ReviewForm";
import { ReviewList } from "./ReviewList";
import { ReviewSummary } from "./ReviewSummary";

const reasonWords = {
  no_order: "Only buyers with a confirmed order can review this item.",
  already_reviewed: "You have already reviewed this item.",
} as const;

async function writeSection(client: ReviewsClient, listingId: string, cookie: string | undefined) {
  if (cookie === undefined) return <p>Sign in to review this item.</p>;
  const eligibility = await client.getReviewEligibility(cookie, listingId);
  if (eligibility.kind !== "ok") return <p>Reviews cannot be written right now.</p>;
  if (eligibility.data.reason !== "ok") return <p>{reasonWords[eligibility.data.reason]}</p>;
  return <ReviewForm listingId={listingId} />;
}

/**
 * Reviews on the product page (F-WEB-17, F-WEB-18): the summary, the published reviews, and either the review form or a
 * short reason. Community decides who may review (NF-SEC-03), so a hidden form is a convenience only (NF-ZT-11).
 */
export async function ReviewsSection({ client, listingId, cookie }: { client: ReviewsClient; listingId: string; cookie: string | undefined }) {
  const [summary, list] = await Promise.all([client.getListingReviewSummary(listingId), client.getListingReviews(listingId)]);
  return (
    <section aria-labelledby="reviews-title" className="reviews">
      <h2 id="reviews-title">Reviews</h2>
      {summary.kind === "ok" && list.kind === "ok" ? (
        <>
          <ReviewSummary summary={summary.data} />
          <ReviewList reviews={list.data.items} />
        </>
      ) : (
        <p>Reviews are not available right now.</p>
      )}
      {summary.kind === "ok" && list.kind === "ok" ? (
        <section aria-labelledby="write-review-title">
          <h2 id="write-review-title">Write a review</h2>
          {await writeSection(client, listingId, cookie)}
        </section>
      ) : null}
    </section>
  );
}
