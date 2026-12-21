import { AppError } from "../domain/errors.js";
import type { IdentityClient, SessionUser } from "../domain/ports.js";
import { sessionResolveResponse } from "../domain/schemas.js";
import { callService, identityTimeoutMs } from "./service-call.js";

export interface IdentityClientOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

/** Calls identity with the moderation_to_identity token. Every failure is E_UPSTREAM except a plain "no session" (NF-ZT-05). */
export class HttpIdentityClient implements IdentityClient {
  constructor(private readonly options: IdentityClientOptions) {}

  async resolveSession(cookie: string): Promise<SessionUser> {
    const result = await callService({
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      path: "/internal/v1/session/resolve",
      method: "POST",
      body: { cookie },
      schema: sessionResolveResponse,
      timeoutMs: identityTimeoutMs,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind === "ok") return result.data;
    if (result.kind === "error" && result.code === "E_UNAUTHENTICATED") throw new AppError("E_UNAUTHENTICATED");
    throw new AppError("E_UPSTREAM");
  }
}
