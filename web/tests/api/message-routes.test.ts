import { describe, expect, it } from "vitest";
import { errorBodySchema } from "../../../contracts/errors";
import { fakeListings, fakeSessionCookie } from "../../src/shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../src/shared/lib/fake-marketplace-client";
import { messageSchema } from "../../src/shared/lib/community-fields";
import { createMessageRoutes } from "../../src/server/message-routes";

const webOrigin = "http://web.invalid:3000";
const cookie = fakeSessionCookie("u-buyer-1");
const mug = fakeListings[0]!;

function send(payload: unknown, headers: Record<string, string> = { cookie }, origin: string | null = webOrigin): Request {
  const all = new Headers({ "content-type": "application/json", ...headers });
  if (origin !== null) all.set("origin", origin);
  return new Request(`${webOrigin}/api/messages`, { method: "POST", headers: all, body: typeof payload === "string" ? payload : JSON.stringify(payload) });
}

describe("message route handler (F-WEB-12, NF-SEC-06)", () => {
  it("T-WEB-028 a valid message returns 201 with the message and its status", async () => {
    const response = await createMessageRoutes({ client: new FakeMarketplaceClient(), webOrigin }).send(send({ listingId: mug.id, body: "Hello" }));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const message = messageSchema.parse(await response.json());
    expect(message.body).toBe("Hello");
    expect(message.status).toBe("published");
  });

  it("NF-SEC-06 a foreign or missing Origin is refused before anything is called", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createMessageRoutes({ client, webOrigin });
    for (const origin of ["http://evil.invalid", null]) {
      const response = await routes.send(send({ listingId: mug.id, body: "Hello" }, { cookie }, origin));
      expect(response.status).toBe(403);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_ORIGIN");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-12 a request without a cookie is E_UNAUTHENTICATED and nothing is called", async () => {
    const client = new FakeMarketplaceClient();
    const response = await createMessageRoutes({ client, webOrigin }).send(send({ listingId: mug.id, body: "Hello" }, {}));
    expect(response.status).toBe(401);
    expect(client.calls).toEqual([]);
  });

  it("NF-SEC-01 an unknown field, a sender field, an empty or long body and bad JSON are E_VALIDATION", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createMessageRoutes({ client, webOrigin });
    const bad: unknown[] = [
      { listingId: mug.id, body: "Hello", senderId: "u-other" },
      { listingId: mug.id, body: "" },
      { listingId: mug.id, body: "a".repeat(1001) },
      { listingId: "not-a-uuid", body: "Hello" },
      "{not json",
    ];
    for (const payload of bad) {
      const response = await routes.send(send(payload));
      expect(response.status, JSON.stringify(payload)).toBe(400);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_VALIDATION");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-12 an unavailable community is E_UPSTREAM with fixed text", async () => {
    const response = await createMessageRoutes({ client: new FakeMarketplaceClient({ unavailable: ["community"] }), webOrigin }).send(send({ listingId: mug.id, body: "Hello" }));
    expect(response.status).toBe(503);
    expect(errorBodySchema.parse(await response.json()).error.message).toBe("Messages are not available right now. Try again later.");
  });
});
