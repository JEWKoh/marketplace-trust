import { z } from "zod";

/** POST /internal/v1/session/resolve. The cookie header value is posted, up to 4096 characters. */
export const requestSchema = z.strictObject({
  cookie: z.string().max(4096),
});

export const responseSchema = z.strictObject({
  userId: z.string().min(1).max(64),
  role: z.enum(["buyer", "seller", "moderator"]),
  displayName: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
});
