import { z } from "zod";

/**
 * Error codes and their HTTP status, defined once (SPEC.md section 5.3).
 * E_ORIGIN is sent by web only.
 */
export const errorCodes = {
  E_VALIDATION: 400,
  E_SERVICE_AUTH: 401,
  E_UNAUTHENTICATED: 401,
  E_FORBIDDEN: 403,
  E_ORIGIN: 403,
  E_NOT_FOUND: 404,
  E_CONFLICT: 409,
  E_TOO_LARGE: 413,
  E_RATE_LIMIT: 429,
  E_INTERNAL: 500,
  E_UPSTREAM: 503,
} as const;

export type ErrorCode = keyof typeof errorCodes;

const codeNames = Object.keys(errorCodes) as [ErrorCode, ...ErrorCode[]];

/** Every error body is { error: { code, message, requestId } }. */
export const errorBodySchema = z.strictObject({
  error: z.strictObject({
    code: z.enum(codeNames),
    message: z.string().min(1).max(200),
    requestId: z.uuid(),
  }),
});

export type ErrorBody = z.infer<typeof errorBodySchema>;
