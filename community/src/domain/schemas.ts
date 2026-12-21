import { z } from "zod";
import { errorStatus } from "./errors.js";

/**
 * Strict request schemas. An unknown field is E_VALIDATION (NF-SEC-01). Caps are from SPEC.md section 4.
 * Text is checked and never changed: no trimming, so what is saved equals what was sent (NF-SEC-11).
 */

const userId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** The sender is the session user and the seller is the listing's seller, so neither is a field. A seller names the buyer of the thread. */
export const sendMessageRequest = z.strictObject({ listingId: z.uuid(), buyerId: userId.optional(), body: z.string().min(1).max(1000) });

/** The author is the session user and the seller is the listing's seller, so neither is a field. Stars are whole numbers. */
export const createReviewRequest = z.strictObject({ listingId: z.uuid(), stars: z.number().int().min(1).max(5), body: z.string().min(1).max(1000) });

/** Moderation may set these two and nothing else (SPEC.md section 6.1 rule 3). */
export const statusRequest = z.strictObject({ status: z.enum(["published", "blocked"]) });

const pageText = z
  .string()
  .regex(/^\d{1,4}$/)
  .refine((value) => Number(value) >= 1)
  .transform(Number);

export const pageQuery = z.strictObject({ page: pageText.optional() });

export const idParam = z.uuid();
export const sellerParam = userId;
export const threadParams = z.strictObject({ listingId: z.uuid(), buyerId: userId });

const probability = z.number().min(0).max(1);
const sentiment = z.strictObject({ label: z.enum(["positive", "mixed", "negative"]), pPositive: probability });

/** What a scorer may answer. Anything else counts as unavailable and the item stays held (NF-ZT-05). */
export const scoreDecision = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("published"), holdReason: z.null(), sentiment: sentiment.optional(), disagreement: z.boolean().optional() }),
  z.strictObject({ status: z.literal("held"), holdReason: z.string().min(1).max(60), sentiment: sentiment.optional(), disagreement: z.boolean().optional() }),
  z.strictObject({ status: z.literal("blocked"), holdReason: z.string().min(1).max(60), sentiment: sentiment.optional(), disagreement: z.boolean().optional() }),
]);
const trustDecision = z.enum(["allow", "flag", "block"]);
/** Reason codes of trust for text (SPEC.md section 5.6). Lowercase, never E_ codes. */
const textReason = z.string().regex(/^(none|injection_rule_[a-z0-9_]+|injection_model|toxicity_model|spam_model|rating_text_mismatch)$/);

/** The answer of POST /v1/text/score. A copy of contracts/trust/text-score.schema.ts, checked against the same examples (NF-CON-01). */
export const textScoreResponse = z.strictObject({
  checks: z.array(z.strictObject({ name: z.string().min(1).max(40), score: probability, decision: trustDecision, reason: textReason })),
  decision: trustDecision,
  reason: textReason,
  sentiment: sentiment.optional(),
  disagreement: z.boolean().optional(),
  queuePriority: z.enum(["normal", "low"]).nullable(),
});

/**
 * Moderation answers 2xx with the queue item (contracts/moderation/queue-fields.ts). A copy, checked against the same
 * examples (NF-CON-01). An answer in any other shape means moderation did not take the item (NF-ZT-05).
 */
export const queueItemResponse = z.strictObject({
  id: z.uuid(),
  sourceService: z.enum(["catalog", "community", "orders"]),
  sourceType: z.enum(["listing", "message", "review", "order"]),
  sourceId: z.uuid(),
  ownerStatus: z.enum(["held", "blocked", "published"]),
  priority: z.enum(["normal", "low"]),
  status: z.enum(["open", "approved", "rejected"]),
  text: z.string().min(1).max(2000),
  checks: z.record(z.string().min(1).max(40), probability),
  reason: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().nullable(),
  decidedBy: z.string().min(1).max(64).nullable(),
  note: z.string().max(500).nullable(),
});

const sessionUser = z.strictObject({
  userId: z.string().min(1).max(64),
  role: z.enum(["buyer", "seller", "moderator"]),
  displayName: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
});

export const sessionResolveResponse = sessionUser;
export const userLookupResponse = z.strictObject({ id: z.string().min(1).max(64) });
export const userByIdResponse = z.strictObject({
  id: z.string().min(1).max(64),
  displayName: z.string().min(1).max(60),
  role: z.enum(["buyer", "seller", "moderator"]),
});

/** GET /internal/v1/listings/{id} of catalog. Anything else is unavailable (NF-ZT-05). */
export const catalogListingResponse = z.strictObject({
  id: z.uuid(),
  sellerId: z.string().min(1).max(64),
  title: z.string().min(1).max(80),
  priceCents: z.number().int().min(100).max(1_000_000),
  status: z.enum(["pending", "published", "held", "blocked"]),
  pictureKey: z.string().min(1).max(40),
});

/** GET /internal/v1/eligibility of orders (contracts/orders/eligibility.schema.ts). The answer is a boolean and nothing else. */
export const ordersEligibilityResponse = z.strictObject({ eligible: z.boolean() });

/** The body of an error answer from another service (SPEC.md section 5.3). */
export const errorBody = z.strictObject({
  error: z.strictObject({
    code: z.enum(Object.keys(errorStatus) as [keyof typeof errorStatus, ...(keyof typeof errorStatus)[]]),
    message: z.string().min(1).max(200),
    requestId: z.uuid(),
  }),
});
