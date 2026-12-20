import { z } from "zod";

/** POST /v1/sign-in. The password cap stops very long input before it is hashed. */
export const requestSchema = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

/** 200. The session cookie is in the Set-Cookie header. */
export const responseSchema = z.strictObject({
  user: z.strictObject({
    id: z.string().min(1).max(64),
    displayName: z.string().min(1).max(60),
    role: z.enum(["buyer", "seller", "moderator"]),
  }),
});
