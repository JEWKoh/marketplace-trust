import { isIP } from "node:net";
import type { ZodType } from "zod";
import { errorResponse, createStateChangingHandler, jsonResponse } from "./http";
import { maxCookieLength } from "./clients/service-call";
import { createIdentityClient, signInRequest, signUpRequest, type IdentityClient } from "./clients/identity-client";
import type { ClientResult } from "../shared/lib/marketplace-client";

/** Same limit as the services (SPEC.md section 4). */
const bodyLimitBytes = 16384;
const unavailableMessage = "Sign-in is not available right now. Try again later.";

type Handler = (request: Request) => Promise<Response>;
type Deps = { identity?: IdentityClient; webOrigin?: string };

/** Reads the body up to the limit. Returns null when it is larger. */
export async function readBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > bodyLimitBytes) return null;
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > bodyLimitBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** The nearest proxy appends the address it saw, so the last entry is the one that is not chosen by the visitor. Anything that is not an IP is dropped. */
export function clientIpOf(request: Request): { clientIp?: string } {
  const last = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return last !== undefined && isIP(last) !== 0 ? { clientIp: last } : {};
}

function refusalOf(result: Exclude<ClientResult<unknown>, { kind: "ok" }>): Response {
  return result.kind === "error" ? errorResponse(result.error.code, result.error.message) : errorResponse("E_UPSTREAM", unavailableMessage);
}

function answer(result: ClientResult<unknown>, setCookies: string[], status = 200): Response {
  if (result.kind !== "ok") return refusalOf(result);
  const response = jsonResponse(result.data, { status });
  for (const cookie of setCookies) response.headers.append("Set-Cookie", cookie);
  return response;
}

/**
 * Route handlers for the browser forms. Each checks the Origin first (NF-SEC-06), validates the body with the
 * contract schema, calls identity from the server and relays its Set-Cookie headers. Token and cookie header
 * values never leave the server in a body.
 */
export function createAccountRoutes(deps: Deps = {}) {
  const identity = (): IdentityClient => (deps.identity ??= createIdentityClient());
  const guard = (handler: Handler): Handler => createStateChangingHandler(handler, { webOrigin: deps.webOrigin });

  async function parseBody<T>(request: Request, schema: ZodType<T>): Promise<{ ok: true; value: T } | { ok: false; response: Response }> {
    const text = await readBody(request);
    if (text === null) return { ok: false, response: errorResponse("E_TOO_LARGE", "The request is too large.") };
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, response: errorResponse("E_VALIDATION", "The request is not valid.") };
    }
    const parsed = schema.safeParse(json);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, response: errorResponse("E_VALIDATION", "The request is not valid.") };
  }

  /** Sign-out and become-seller need the cookie of the visitor. Without one identity is not called. */
  function sessionCookie(request: Request): string | Response {
    const cookie = request.headers.get("cookie") ?? "";
    if (cookie === "") return errorResponse("E_UNAUTHENTICATED", "Sign in to continue.");
    if (cookie.length > maxCookieLength) return errorResponse("E_VALIDATION", "The request is not valid.");
    return cookie;
  }

  return {
    signUp: guard(async (request) => {
      const body = await parseBody(request, signUpRequest);
      if (!body.ok) return body.response;
      const outcome = await identity().signUp(body.value, clientIpOf(request));
      return answer(outcome.result, outcome.setCookies, 201);
    }),
    signIn: guard(async (request) => {
      const body = await parseBody(request, signInRequest);
      if (!body.ok) return body.response;
      const outcome = await identity().signIn(body.value, clientIpOf(request));
      return answer(outcome.result, outcome.setCookies);
    }),
    signOut: guard(async (request) => {
      const cookie = sessionCookie(request);
      if (cookie instanceof Response) return cookie;
      const outcome = await identity().signOut(cookie, clientIpOf(request));
      return answer(outcome.result, outcome.setCookies);
    }),
    becomeSeller: guard(async (request) => {
      const cookie = sessionCookie(request);
      if (cookie instanceof Response) return cookie;
      return answer(await identity().becomeSeller(cookie, clientIpOf(request)), []);
    }),
  };
}

/** The handlers used by the route files. */
export const accountRoutes = createAccountRoutes();
