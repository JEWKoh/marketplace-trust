import type { ClientResult, MarketplaceClient, ServiceHealth, ServiceName } from "./marketplace-client";

type FakeOptions = { unavailable?: readonly ServiceName[] | "all" };

/** In-memory MarketplaceClient for component and hook tests. It makes no network call. */
export class FakeMarketplaceClient implements MarketplaceClient {
  readonly calls: string[] = [];
  private readonly unavailable: readonly ServiceName[] | "all";

  constructor(options: FakeOptions = {}) {
    this.unavailable = options.unavailable ?? [];
  }

  async getServiceHealth(service: ServiceName): Promise<ClientResult<ServiceHealth>> {
    this.calls.push(`getServiceHealth:${service}`);
    if (this.unavailable === "all" || this.unavailable.includes(service)) return { kind: "unavailable" };
    return { kind: "ok", data: { status: "ok" } };
  }
}
