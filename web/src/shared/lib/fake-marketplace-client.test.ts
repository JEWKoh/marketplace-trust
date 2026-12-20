import { describe, expect, it } from "vitest";
import { runMarketplaceClientContract } from "../../../tests/helpers/marketplace-client-contract";
import { FakeMarketplaceClient } from "./fake-marketplace-client";

runMarketplaceClientContract("FakeMarketplaceClient", (scenario) =>
  scenario === "up" ? new FakeMarketplaceClient() : new FakeMarketplaceClient({ unavailable: "all" }),
);

describe("FakeMarketplaceClient", () => {
  it("T-CLI-001 can make one service unavailable and records its calls", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["orders"] });
    expect(await client.getServiceHealth("orders")).toEqual({ kind: "unavailable" });
    expect(await client.getServiceHealth("catalog")).toEqual({ kind: "ok", data: { status: "ok" } });
    expect(client.calls).toEqual(["getServiceHealth:orders", "getServiceHealth:catalog"]);
  });
});
