import { z } from "zod";

/** Shared field definitions of the moderation contracts (SPEC.md sections 4 and 7.6). */
export const sourceServiceField = z.enum(["catalog", "community", "orders"]);
export const sourceTypeField = z.enum(["listing", "message", "review", "order"]);
export const ownerStatusField = z.enum(["held", "blocked", "published"]);
export const priorityField = z.enum(["normal", "low"]);
export const queueStatusField = z.enum(["open", "approved", "rejected"]);
export const checksField = z.record(z.string().min(1).max(40), z.number().min(0).max(1));

/** A queue item as every answer shows it. The text is a copy of at most 2000 characters. */
export const queueItem = z.strictObject({
  id: z.uuid(),
  sourceService: sourceServiceField,
  sourceType: sourceTypeField,
  sourceId: z.uuid(),
  ownerStatus: ownerStatusField,
  priority: priorityField,
  status: queueStatusField,
  text: z.string().min(1).max(2000),
  checks: checksField,
  reason: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().nullable(),
  decidedBy: z.string().min(1).max(64).nullable(),
  note: z.string().max(500).nullable(),
});

export const pageQueryField = z
  .string()
  .regex(/^\d{1,4}$/)
  .refine((value) => Number(value) >= 1);
