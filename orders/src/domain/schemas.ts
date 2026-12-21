import { z } from "zod";
import { errorStatus } from "./errors.js";

/**
 * Strict request schemas. An unknown field is E_VALIDATION (NF-SEC-01). Caps are from SPEC.md section 4.
 * Text is checked and never changed: no trimming, so what is saved equals what was sent (NF-SEC-11).
 */

/** The payment step takes no card data, so 13 to 19 digits in a row are refused anywhere in the address (F-ORD-02). */
const cardLikeDigits = /\d{13,19}/;
const addressText = z
  .string()
  .min(1)
  .max(100)
  .refine((value) => !cardLikeDigits.test(value));

const addressSchema = z.strictObject({ name: addressText, line1: addressText, city: addressText, postcode: addressText, country: addressText });
const quantity = z.number().int().min(1).max(10);

/** The server decides money: a price, total, buyer or seller field is an unknown field and refused. */
export const createOrderRequest = z
  .strictObject({
    lines: z.array(z.strictObject({ listingId: z.uuid(), quantity })).min(1).max(10),
    address: addressSchema,
    payment: z.strictObject({ method: z.literal("demo") }),
  })
  .refine((body) => new Set(body.lines.map((line) => line.listingId)).size === body.lines.length);

/** Moderation may set these two and nothing else (SPEC.md section 6.1 rule 3). */
export const orderStatusRequest = z.strictObject({ status: z.enum(["published", "blocked"]) });

const pageText = z
  .string()
  .regex(/^\d{1,4}$/)
  .refine((value) => Number(value) >= 1)
  .transform(Number);

export const pageQuery = z.strictObject({ page: pageText.optional() });

export const orderIdParam = z.uuid();

/** GET /internal/v1/eligibility. The buyer id is an identity user id. */
export const eligibilityQuery = z.strictObject({ buyerId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), listingId: z.uuid() });

/** What a scorer may answer. Anything else counts as unavailable and the order stays held (NF-ZT-05). */
const fraudScore = z.number().min(0).max(1).optional();
export const scoreDecision = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("published"), holdReason: z.null(), fraudScore }),
  z.strictObject({ status: z.literal("held"), holdReason: z.string().min(1).max(60), fraudScore }),
  z.strictObject({ status: z.literal("blocked"), holdReason: z.string().min(1).max(60), fraudScore }),
]);

const probability = z.number().min(0).max(1);

/**
 * POST /v1/orders/score of trust (contracts/trust/order-score.schema.ts). A copy, checked against the same examples
 * (NF-CON-01). An answer in any other shape means trust did not decide (NF-ZT-05).
 */
export const orderScoreResponse = z.strictObject({
  score: probability,
  decision: z.enum(["allow", "flag", "block"]),
  reason: z.string().regex(/^(none|fraud_cost_threshold|fraud_high)$/),
  thresholds: z.strictObject({ flag: probability, block: probability }),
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

/** The body of an error answer from another service (SPEC.md section 5.3). */
export const errorBody = z.strictObject({
  error: z.strictObject({
    code: z.enum(Object.keys(errorStatus) as [keyof typeof errorStatus, ...(keyof typeof errorStatus)[]]),
    message: z.string().min(1).max(200),
    requestId: z.uuid(),
  }),
});
