import { AppError } from "../domain/errors.js";
import type { IdentityClient, PublicUser, SessionUser } from "../domain/ports.js";
import { sessionResolveResponse, userByIdResponse, userLookupResponse } from "../domain/schemas.js";
import { callService, identityTimeoutMs, type CallResult } from "./service-call.js";

export interface IdentityClientOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

/** Calls identity with the community_to_identity token. Every failure is E_UPSTREAM except a plain "no session" (NF-ZT-05). */
export class HttpIdentityClient implements IdentityClient {
  constructor(private readonly options: IdentityClientOptions) {}

  private base() {
    return {
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      timeoutMs: identityTimeoutMs,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    };
  }

  async resolveSession(cookie: string): Promise<SessionUser> {
    const result = await callService({ ...this.base(), path: "/internal/v1/session/resolve", method: "POST", body: { cookie }, schema: sessionResolveResponse });
    if (result.kind === "error" && result.code === "E_UNAUTHENTICATED") throw new AppError("E_UNAUTHENTICATED");
    return answer(result);
  }

  async lookupSeedUser(email: string): Promise<{ id: string }> {
    const result = await callService({ ...this.base(), path: `/internal/v1/users/lookup?email=${encodeURIComponent(email)}`, schema: userLookupResponse });
    return answer(result);
  }

  async publicUser(id: string): Promise<PublicUser> {
    const result = await callService({ ...this.base(), path: `/internal/v1/users/${encodeURIComponent(id)}`, schema: userByIdResponse });
    return answer(result);
  }
}

function answer<T>(result: CallResult<T>): T {
  if (result.kind === "ok") return result.data;
  if (result.kind === "error" && result.code === "E_NOT_FOUND") throw new AppError("E_NOT_FOUND");
  throw new AppError("E_UPSTREAM");
}
