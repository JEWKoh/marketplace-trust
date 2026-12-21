import { z } from "zod";

/**
 * The body of POST /api/moderation/decision. The moderator is the session user and the owner of the item is known to
 * moderation, so neither is a field. The note is never trimmed (NF-SEC-11). Strict, so an actor field is E_VALIDATION (NF-ZT-04).
 */
export const noteMax = 500;
export const decisionBodySchema = z.strictObject({
  itemId: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(noteMax).optional(),
});
