import { responseSchema as meSellerSchema } from "../../../../contracts/identity/me-seller.schema";
import { requestSchema as resolveRequest, responseSchema as resolveSchema } from "../../../../contracts/identity/session-resolve.schema";
import { requestSchema as signInRequest, responseSchema as signInSchema } from "../../../../contracts/identity/sign-in.schema";
import { responseSchema as signOutSchema } from "../../../../contracts/identity/sign-out.schema";
import { requestSchema as signUpRequest, responseSchema as signUpSchema } from "../../../../contracts/identity/sign-up.schema";
import type { z } from "zod";
import type { ClientResult } from "../../shared/lib/marketplace-client";
import { getWebOrigin, type Env } from "../config/web";
import { callService } from "./service-call";

export { meSellerSchema, resolveRequest, resolveSchema, signInRequest, signInSchema, signOutSchema, signUpRequest, signUpSchema };

export type SignInInput = z.infer<typeof signInRequest>;
export type SignUpInput = z.infer<typeof signUpRequest>;
export type SessionUser = z.infer<typeof signInSchema>;
export type Me = z.infer<typeof meSellerSchema>;

/** The result of a call that may start or end a session. setCookies is empty unless the answer is ok. */
export type SessionOutcome<T> = { result: ClientResult<T>; setCookies: string[] };

export type CallContext = { clientIp?: string };

export interface IdentityClient {
  signUp(input: SignUpInput, context: CallContext): Promise<SessionOutcome<SessionUser>>;
  signIn(input: SignInInput, context: CallContext): Promise<SessionOutcome<SessionUser>>;
  signOut(cookie: string, context: CallContext): Promise<SessionOutcome<Record<string, never>>>;
  becomeSeller(cookie: string, context: CallContext): Promise<ClientResult<Me>>;
  resolveSession(cookie: string): Promise<ClientResult<Me>>;
}

type ClientOptions = { fetchImpl?: typeof fetch; env?: Env };

/** The identity calls of web (SPEC.md section 6.4). Server code only. The cookie of the user travels as X-User-Cookie. */
export function createIdentityClient(options: ClientOptions = {}): IdentityClient {
  const env = options.env ?? process.env;
  const origin = getWebOrigin(env);
  const base = { service: "identity", method: "POST", fetchImpl: options.fetchImpl, env } as const;

  async function withCookies<T>(call: (onHeaders: (headers: Headers) => void) => Promise<ClientResult<T>>): Promise<SessionOutcome<T>> {
    let setCookies: string[] = [];
    const result = await call((headers) => {
      setCookies = headers.getSetCookie();
    });
    return { result, setCookies: result.kind === "ok" ? setCookies : [] };
  }

  return {
    signUp: (input, context) =>
      withCookies((onHeaders) => callService({ ...base, path: "/v1/sign-up", body: input, schema: signUpSchema, origin, clientIp: context.clientIp, onHeaders })),
    signIn: (input, context) =>
      withCookies((onHeaders) => callService({ ...base, path: "/v1/sign-in", body: input, schema: signInSchema, origin, clientIp: context.clientIp, onHeaders })),
    signOut: (cookie, context) =>
      withCookies((onHeaders) => callService({ ...base, path: "/v1/sign-out", schema: signOutSchema, origin, cookie, clientIp: context.clientIp, onHeaders })),
    becomeSeller: (cookie, context) => callService({ ...base, path: "/v1/me/seller", schema: meSellerSchema, origin, cookie, clientIp: context.clientIp }),
    resolveSession: (cookie) => callService({ ...base, path: "/internal/v1/session/resolve", body: { cookie }, schema: resolveSchema }),
  };
}
