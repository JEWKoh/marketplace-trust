import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { AppError } from "../domain/errors.js";
import type { AuthGateway, AuthResult } from "../domain/ports.js";

/**
 * Better Auth, configured as in design.md section 2.3. Its own rate limiter is off because identity runs
 * its own (D-23), and its logger is off so that every log line has the fixed fields (NF-OBS-03).
 */
export function createAuth(options: { secret: string; baseUrl: string; webOrigin: string; database: BetterAuthOptions["database"] }) {
  return betterAuth({
    secret: options.secret,
    baseURL: options.baseUrl,
    database: options.database,
    trustedOrigins: [options.webOrigin],
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128, autoSignIn: true },
    user: { additionalFields: { role: { type: "string", required: false, defaultValue: "buyer", input: false } } },
    session: { expiresIn: 7 * 24 * 3600, updateAge: 24 * 3600 },
    advanced: { useSecureCookies: true },
    rateLimit: { enabled: false },
    logger: { disabled: true },
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;

/** Better Auth answered with something identity cannot use. Reported as an internal error, never shown. */
export class AuthUnavailableError extends Error {
  constructor() {
    super("The auth library gave an unusable answer");
    this.name = "AuthUnavailableError";
  }
}

const userAnswer = z.object({ user: z.object({ id: z.string().min(1), name: z.string(), role: z.enum(["buyer", "seller", "moderator"]) }) });
const sessionAnswer = z.object({ session: z.object({ userId: z.string().min(1) }) });

function mapError(error: unknown): Error {
  if (!(error instanceof APIError)) return error instanceof Error ? error : new AuthUnavailableError();
  const code = String(error.body?.code ?? "");
  if (code.startsWith("USER_ALREADY_EXISTS")) return new AppError("E_CONFLICT");
  if (error.statusCode === 401 || code === "INVALID_EMAIL_OR_PASSWORD") return new AppError("E_UNAUTHENTICATED");
  if (error.statusCode >= 400 && error.statusCode < 500) return new AppError("E_VALIDATION");
  return new AuthUnavailableError();
}

/** Characters that cannot be in a header value are refused before Better Auth sees them. */
const unsafeHeaderValue = /[^\x20-\x7e]/;

export class BetterAuthGateway implements AuthGateway {
  constructor(private readonly auth: AuthInstance) {}

  async signUp(input: { name: string; email: string; password: string }, origin: string): Promise<AuthResult> {
    try {
      const answer = await this.auth.api.signUpEmail({ body: input, headers: new Headers({ origin }), returnHeaders: true });
      return this.result(answer);
    } catch (error) {
      throw mapError(error);
    }
  }

  async signIn(input: { email: string; password: string }, origin: string): Promise<AuthResult> {
    try {
      const answer = await this.auth.api.signInEmail({ body: input, headers: new Headers({ origin }), returnHeaders: true });
      return this.result(answer);
    } catch (error) {
      throw mapError(error);
    }
  }

  async signOut(cookie: string, origin: string): Promise<string[]> {
    try {
      const answer = await this.auth.api.signOut({ headers: new Headers({ cookie, origin }), returnHeaders: true });
      return answer.headers.getSetCookie();
    } catch (error) {
      throw mapError(error);
    }
  }

  async sessionUserId(cookie: string): Promise<string | null> {
    if (unsafeHeaderValue.test(cookie)) return null;
    try {
      const answer: unknown = await this.auth.api.getSession({ headers: new Headers({ cookie }) });
      if (answer === null || answer === undefined) return null;
      const parsed = sessionAnswer.safeParse(answer);
      if (!parsed.success) throw new AuthUnavailableError();
      return parsed.data.session.userId;
    } catch (error) {
      throw mapError(error);
    }
  }

  private result(answer: { headers: Headers; response: unknown }): AuthResult {
    const parsed = userAnswer.safeParse(answer.response);
    if (!parsed.success) throw new AuthUnavailableError();
    return { user: parsed.data.user, setCookies: answer.headers.getSetCookie() };
  }
}
