import { z } from "zod";

/** GET /internal/v1/users/lookup?email=. Seed scripts only. The query is described as an object. */
export const requestSchema = z.strictObject({
  email: z.email().max(254),
});

export const responseSchema = z.strictObject({
  id: z.string().min(1).max(64),
});
