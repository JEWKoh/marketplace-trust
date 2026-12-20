/**
 * The one interface through which UI code gets service data (NF-CLI-01). The real client makes server-side HTTP
 * calls and validates each answer with its contract schema. FakeMarketplaceClient serves tests. Both pass the
 * suite in tests/helpers/marketplace-client-contract.ts. One method per use case, split by feature interface.
 */
import type { ErrorCode } from "../../../../contracts/errors";

/** The services that web calls. Trust is called by other services only. */
export const serviceNames = ["identity", "catalog", "community", "orders", "moderation"] as const;
export type ServiceName = (typeof serviceNames)[number];

/**
 * ok: the answer passed its schema. error: the service refused with one of its error codes and a safe message.
 * unavailable: no answer, a timeout, or an answer that failed its schema (NF-ZT-08).
 */
export type ClientResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "error"; error: { code: ErrorCode; message: string } }
  | { kind: "unavailable" };

export type ServiceHealth = { status: "ok" };

export interface ServiceHealthClient {
  getServiceHealth(service: ServiceName): Promise<ClientResult<ServiceHealth>>;
}

/** Feature interfaces are added here as their Parts are built. */
export interface MarketplaceClient extends ServiceHealthClient {}
