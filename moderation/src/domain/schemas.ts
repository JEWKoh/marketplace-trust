import { z } from "zod";
import { errorStatus } from "./errors.js";
import { ownerStatuses, priorities, queueStatuses, sourceServices, sourceTypes } from "./ports.js";

/**
 * Strict request schemas. An unknown field is E_VALIDATION (NF-SEC-01). Caps are from SPEC.md section 4.
 * Text is checked and never changed: no trimming, so what is saved equals what was sent (NF-SEC-11).
 * Copies of contracts/moderation/*.schema.ts, checked against the same examples (NF-CON-01).
 */

const probability = z.number().min(0).max(1);

/** The actor of a decision is the session user, so there is no actor field anywhere (NF-ZT-04). */
export const submitRequest = z.strictObject({
  sourceService: z.enum(sourceServices).optional(),
  sourceType: z.enum(sourceTypes),
  sourceId: z.uuid(),
  text: z.string().min(1).max(2000),
  status: z.enum(ownerStatuses),
  reason: z.string().min(1).max(60),
  priority: z.enum(priorities),
  checks: z.record(z.string().min(1).max(40), probability).refine((checks) => Object.keys(checks).length <= 8).optional(),
});

export const decisionRequest = z.strictObject({ decision: z.enum(["approve", "reject"]), note: z.string().max(500).optional() });

const pageText = z
  .string()
  .regex(/^\d{1,4}$/)
  .refine((value) => Number(value) >= 1)
  .transform(Number);

export const pageQuery = z.strictObject({ page: pageText.optional() });

export const idParam = z.uuid();

/** What an owner answers on its status endpoint (contracts/catalog/listing-status.schema.ts, contracts/orders/order-status.schema.ts). */
export const ownerStatusResponse = z.strictObject({
  id: z.uuid(),
  status: z.enum(["pending", "published", "held", "blocked"]),
  holdReason: z.string().min(1).max(60).nullable(),
});

const sessionUser = z.strictObject({
  userId: z.string().min(1).max(64),
  role: z.enum(["buyer", "seller", "moderator"]),
  displayName: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
});

export const sessionResolveResponse = sessionUser;

/** The queue item as every answer shows it. */
export const queueItemView = z.strictObject({
  id: z.uuid(),
  sourceService: z.enum(sourceServices),
  sourceType: z.enum(sourceTypes),
  sourceId: z.uuid(),
  ownerStatus: z.enum(ownerStatuses),
  priority: z.enum(priorities),
  status: z.enum(queueStatuses),
  text: z.string().min(1).max(2000),
  checks: z.record(z.string().min(1).max(40), probability),
  reason: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().nullable(),
  decidedBy: z.string().min(1).max(64).nullable(),
  note: z.string().max(500).nullable(),
});

/** The body of an error answer from another service (SPEC.md section 5.3). */
export const errorBody = z.strictObject({
  error: z.strictObject({
    code: z.enum(Object.keys(errorStatus) as [keyof typeof errorStatus, ...(keyof typeof errorStatus)[]]),
    message: z.string().min(1).max(200),
    requestId: z.uuid(),
  }),
});
