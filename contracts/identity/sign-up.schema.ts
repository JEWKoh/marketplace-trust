import { z } from "zod";

/** POST /v1/sign-up. Web sends the visitor's data. There is no role field: every new account is a buyer. */
export const requestSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  email: z.email().max(254),
  password: z.string().min(12).max(128),
});

/** 201. The session cookie is in the Set-Cookie header, not in the body. */
export const responseSchema = z.strictObject({
  user: z.strictObject({
    id: z.string().min(1).max(64),
    displayName: z.string().min(1).max(60),
    role: z.enum(["buyer", "seller", "moderator"]),
  }),
});
