import { responseSchema as healthSchema } from "../../../../contracts/service-wide/health.schema";
import type { ClientResult, MarketplaceClient, ServiceHealth, ServiceName } from "../../shared/lib/marketplace-client";
import type { Env } from "../config/web";
import { callService } from "./service-call";

export { healthSchema };

type ClientOptions = { fetchImpl?: typeof fetch; env?: Env };

/** The real MarketplaceClient. Server code only: it reads tokens from the environment. */
export function createHttpMarketplaceClient(options: ClientOptions = {}): MarketplaceClient {
  return {
    getServiceHealth(service: ServiceName): Promise<ClientResult<ServiceHealth>> {
      return callService({ service, path: "/health", schema: healthSchema, withToken: false, fetchImpl: options.fetchImpl, env: options.env });
    },
  };
}
