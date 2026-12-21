import { z } from "zod";
import { pageQueryField } from "./queue-fields.js";

/** GET /v1/audit. Web with a moderator session. Newest first, 20 per page. */
export const requestSchema = z.strictObject({ page: pageQueryField.optional() });

export const responseSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        id: z.number().int().min(1),
        at: z.iso.datetime(),
        actorUserId: z.string().min(1).max(64),
        actorName: z.string().min(1).max(60),
        action: z.string().min(1).max(40),
        itemId: z.uuid(),
        decision: z.enum(["approve", "reject"]),
        note: z.string().max(500).nullable(),
        outcome: z.string().min(1).max(40),
      }),
    )
    .max(20),
  page: z.number().int().min(1),
  pageSize: z.literal(20),
  total: z.number().int().min(0),
});
