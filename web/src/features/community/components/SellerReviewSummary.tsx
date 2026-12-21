import type { ReviewsClient } from "../../../shared/lib/marketplace-client";
import { ReviewSummary } from "./ReviewSummary";

/** The sentiment summary of all reviews of a seller (F-WEB-17 R1). Public, so it needs no session. */
export async function SellerReviewSummary({ client, sellerId }: { client: ReviewsClient; sellerId: string }) {
  const summary = await client.getSellerReviewSummary(sellerId);
  return (
    <section aria-labelledby="seller-reviews-title">
      <h2 id="seller-reviews-title">Reviews</h2>
      {summary.kind === "ok" ? <ReviewSummary summary={summary.data} /> : <p>Reviews are not available right now.</p>}
    </section>
  );
}
