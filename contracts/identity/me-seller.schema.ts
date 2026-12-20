import { z } from "zod";

/** POST /v1/me/seller has no body. The session cookie travels in X-User-Cookie. */
export const responseSchema = z.strictObject({
  userId: z.string().min(1).max(64),
  role: z.enum(["buyer", "seller", "moderator"]),
  displayName: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
});
