import { describe, expect, it } from "vitest";
import { serviceNames, type MarketplaceClient } from "../../src/shared/lib/marketplace-client";

/** "up": every service answers. "down": no service can be reached. */
export type ClientScenario = "up" | "down";

/**
 * One suite for every MarketplaceClient (NF-CLI-01). The fake and the real client both run it, so either
 * one can replace the other without a change in a component.
 */
export function runMarketplaceClientContract(name: string, makeClient: (scenario: ClientScenario) => MarketplaceClient): void {
  describe(`MarketplaceClient contract: ${name}`, () => {
    it("T-CLI-001 a service that is up answers ok with the health body", async () => {
      const client = makeClient("up");
      for (const service of serviceNames) {
        expect(await client.getServiceHealth(service), service).toEqual({ kind: "ok", data: { status: "ok" } });
      }
    });

    it("T-CLI-001 a service that cannot be reached is unavailable and the call does not throw", async () => {
      const client = makeClient("down");
      for (const service of serviceNames) {
        expect(await client.getServiceHealth(service), service).toEqual({ kind: "unavailable" });
      }
    });

    it("T-CLI-001 the same call gives the same answer twice", async () => {
      const client = makeClient("up");
      expect(await client.getServiceHealth("catalog")).toEqual(await client.getServiceHealth("catalog"));
    });

    it("T-CLI-001 the answer never carries a token, a stack or a raw body", async () => {
      for (const scenario of ["up", "down"] as const) {
        const text = JSON.stringify(await makeClient(scenario).getServiceHealth("identity"));
        expect(text).not.toMatch(/token|bearer|stack|at \w+ \(/i);
      }
    });
  });
}
