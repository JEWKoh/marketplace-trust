/** Error codes of SPEC.md section 5.3 that identity can send, with the safe message of design.md section 2.2. */
export const errorStatus = {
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

export type ErrorCode = keyof typeof errorStatus;

export const safeMessages: Record<ErrorCode, string> = {
  E_VALIDATION: "The request is not valid.",
  E_SERVICE_AUTH: "Service authentication failed.",
  E_UNAUTHENTICATED: "Email or password is not correct.",
  E_FORBIDDEN: "You are not allowed to do this.",
  E_ORIGIN: "The request origin is not allowed.",
  E_NOT_FOUND: "Not found.",
  E_CONFLICT: "The account could not be created.",
  E_TOO_LARGE: "The request is too large.",
  E_RATE_LIMIT: "Too many requests. Try again later.",
  E_INTERNAL: "Something went wrong.",
  E_UPSTREAM: "A required service is not available.",
};

/** An error that may be shown to the caller. The message is fixed text, never a copy of the request. */
export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    readonly retryAfterSeconds?: number,
  ) {
    super(safeMessages[code]);
    this.name = "AppError";
    this.status = errorStatus[code];
  }
}
