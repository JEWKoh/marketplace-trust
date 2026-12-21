import { AppError } from "../domain/errors.js";
import type { OwnerClient, OwnerStatusChange, SourceService, SourceType } from "../domain/ports.js";
import { ownerStatusResponse } from "../domain/schemas.js";
import { callService, defaultTimeoutMs } from "./service-call.js";

export interface OwnerLink {
  baseUrl: string;
  token: string;
}

export interface OwnerClientOptions {
  catalog: OwnerLink;
  community: OwnerLink;
  orders: OwnerLink;
  fetchImpl?: typeof fetch;
}

/** The fixed path of each source type on its owner. Only the id is added, and it is a uuid checked on receipt (NF-SEC-13). */
const statusPath: Record<SourceType, (id: string) => string> = {
  listing: (id) => `/internal/v1/listings/${encodeURIComponent(id)}/status`,
  message: (id) => `/internal/v1/messages/${encodeURIComponent(id)}/status`,
  review: (id) => `/internal/v1/reviews/${encodeURIComponent(id)}/status`,
  order: (id) => `/internal/v1/orders/${encodeURIComponent(id)}/status`,
};

/**
 * Calls the owner with the moderation_to_<owner> token and asks for published or blocked, nothing else. The answer
 * must be the same item with the status that was asked for. Anything else is "not confirmed" (NF-ZT-05, F-MOD-03).
 */
export class HttpOwnerClient implements OwnerClient {
  constructor(private readonly options: OwnerClientOptions) {}

  async setStatus(item: { sourceService: SourceService; sourceType: SourceType; sourceId: string }, status: OwnerStatusChange): Promise<void> {
    const link = this.options[item.sourceService];
    const result = await callService({
      baseUrl: link.baseUrl,
      token: link.token,
      path: statusPath[item.sourceType](item.sourceId),
      method: "PATCH",
      body: { status },
      schema: ownerStatusResponse,
      timeoutMs: defaultTimeoutMs,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind !== "ok" || result.data.id !== item.sourceId || result.data.status !== status) throw new AppError("E_UPSTREAM");
  }
}
