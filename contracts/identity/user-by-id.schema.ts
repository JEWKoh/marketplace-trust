import { z } from "zod";

/** GET /internal/v1/users/{id}. Public fields only: no email, no hash. */
export const responseSchema = z.strictObject({
  id: z.string().min(1).max(64),
  displayName: z.string().min(1).max(60),
  role: z.enum(["buyer", "seller", "moderator"]),
});
