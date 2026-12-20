import { z } from "zod";

/** Reason codes returned by trust for text (SPEC.md section 5.6). Lowercase, never E_ codes. */
export const textReasonPattern = /^(none|injection_rule_[a-z0-9_]+|injection_model|toxicity_model|spam_model|rating_text_mismatch)$/;

const decision = z.enum(["allow", "flag", "block"]);
const probability = z.number().min(0).max(1);

/** POST /v1/text/score. Text is 1 to 2000 characters (SPEC.md section 4). */
export const requestSchema = z.strictObject({
  context: z.enum(["listing", "message", "review"]),
  text: z.string().min(1).max(2000),
  stars: z.number().int().min(1).max(5).optional(),
});

export const responseSchema = z.strictObject({
  checks: z.array(
    z.strictObject({
      name: z.string().min(1).max(40),
      score: probability,
      decision,
      reason: z.string().regex(textReasonPattern),
    }),
  ),
  decision,
  reason: z.string().regex(textReasonPattern),
  sentiment: z.strictObject({ label: z.enum(["positive", "mixed", "negative"]), pPositive: probability }).optional(),
  disagreement: z.boolean().optional(),
  queuePriority: z.enum(["normal", "low"]).nullable(),
});
