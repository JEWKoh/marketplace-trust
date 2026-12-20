import { z } from "zod";

/** Strict request schemas. An unknown field is E_VALIDATION (NF-SEC-01). Caps are from SPEC.md section 4. */
export const signUpRequest = z.strictObject({
  name: z.string().trim().min(1).max(60),
  email: z.email().max(254),
  password: z.string().min(12).max(128),
});

export const signInRequest = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

export const emptyRequest = z.strictObject({});

export const resolveRequest = z.strictObject({
  cookie: z.string().max(4096),
});

export const userIdParam = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const lookupQuery = z.strictObject({
  email: z.email().max(254),
});
