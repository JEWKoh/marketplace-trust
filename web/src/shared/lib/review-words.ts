import type { Review } from "./marketplace-client";

/** The words a reviewer sees for the status of a review (UIUX.md section 5). The hold reason is never shown. */
export const reviewStatusWords: Record<Review["status"], string> = {
  published: "Published",
  pending: "Pending",
  held: "Under review",
  blocked: "Not published",
};

/** The label of a review in words. The model has no neutral class (F-WEB-17 R3). */
export const sentimentWords: Record<NonNullable<Review["sentimentLabel"]>, string> = {
  positive: "Positive",
  mixed: "Mixed",
  negative: "Negative",
};

export function reviewCountWords(count: number): string {
  return `${count} ${count === 1 ? "review" : "reviews"}`;
}

export function percentOf(share: number): string {
  return `${Math.round(share * 100)}%`;
}
