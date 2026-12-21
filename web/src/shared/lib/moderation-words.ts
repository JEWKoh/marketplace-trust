import type { QueueItem } from "./marketplace-client";

/** What the moderator reads for a source type (UIUX.md section 4). */
export const sourceWords: Record<QueueItem["sourceType"], string> = {
  listing: "Listing",
  message: "Message",
  review: "Review",
  order: "Order",
};

export const priorityWords: Record<QueueItem["priority"], string> = {
  normal: "Normal priority",
  low: "Low priority",
};

/** The decision chip of the owner status: held is Flag, blocked is Block, published (a flagged but visible review) is Allow. */
export const chipOf: Record<QueueItem["ownerStatus"], "allow" | "flag" | "block"> = {
  held: "flag",
  blocked: "block",
  published: "allow",
};

/** The reason codes of SPEC.md section 5.6 in words for a moderator. An unknown code is shown as it is. */
export function reasonWords(reason: string): string {
  if (reason.startsWith("injection_rule_")) return "Injection rule matched";
  const known: Record<string, string> = {
    none: "No reason given",
    injection_model: "Injection model",
    toxicity_model: "Toxicity model",
    spam_model: "Spam model",
    rating_text_mismatch: "Stars and text disagree",
    fraud_cost_threshold: "Fraud model, cost threshold",
    fraud_high: "Fraud model, high score",
    trust_unavailable: "Trust was not available",
    moderation_unavailable: "Moderation was not available",
  };
  return known[reason] ?? reason;
}

/** A score from 0 to 1 as a number with a word (flag at 0.5, block at 0.9, SPEC.md section 4). */
export function scoreWords(name: string, score: number): string {
  const word = score >= 0.9 ? "very high" : score >= 0.5 ? "high" : "low";
  return `${name} ${score.toFixed(2)}, ${word}`;
}

export function itemCountWords(total: number): string {
  return `${total} open ${total === 1 ? "item" : "items"}`;
}

export const decisionWords = { approve: "Approved", reject: "Rejected" } as const;

/** The date and the time in UTC, as text. */
export function timeOf(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}
