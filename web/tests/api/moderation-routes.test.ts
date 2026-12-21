import { describe, expect, it } from "vitest";
import { errorBodySchema } from "../../../contracts/errors";
import { responseSchema as decisionAnswer } from "../../../contracts/moderation/queue-decision.schema";
import { createHttpMarketplaceClient } from "../../src/server/clients/http-marketplace-client";
import { createModerationRoutes } from "../../src/server/moderation-routes";
import { fakeSessionCookie } from "../../src/shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../src/shared/lib/fake-marketplace-client";
import { fakeModeratorId, fakeQueueItems } from "../../src/shared/lib/fake-moderation-data";

const webOrigin = "http://web.invalid:3000";
const moderatorCookie = fakeSessionCookie(fakeModeratorId);
const buyerCookie = fakeSessionCookie("u-buyer-1");
const item = fakeQueueItems[0]!;

function post(payload: unknown, headers: Record<string, string> = { cookie: moderatorCookie }, origin: string | null = webOrigin): Request {
  const all = new Headers({ "content-type": "application/json", ...headers });
  if (origin !== null) all.set("origin", origin);
  return new Request(`${webOrigin}/api/moderation/decision`, { method: "POST", headers: all, body: typeof payload === "string" ? payload : JSON.stringify(payload) });
}

describe("moderation decision route handler (F-WEB-10, NF-ZT-11, NF-SEC-06)", () => {
  it("F-WEB-10 a moderator decision returns 200 with the closed item", async () => {
    const response = await createModerationRoutes({ client: new FakeMarketplaceClient(), webOrigin }).decide(post({ itemId: item.id, decision: "approve", note: "Looks fine" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(decisionAnswer.parse(await response.json())).toMatchObject({ id: item.id, status: "approved", note: "Looks fine" });
  });

  it("T-ZT-020 a buyer who calls the decision route directly gets E_FORBIDDEN and nothing changes", async () => {
    const client = new FakeMarketplaceClient();
    const response = await createModerationRoutes({ client, webOrigin }).decide(post({ itemId: item.id, decision: "approve" }, { cookie: buyerCookie }));
    expect(response.status).toBe(403);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_FORBIDDEN");
    const queue = await client.getModerationQueue(moderatorCookie);
    expect(queue.kind === "ok" && queue.data.total).toBe(3);
  });

  it("T-ZT-020 the same refusal comes from the real client when moderation answers 403", async () => {
    const refusing = (async () =>
      Response.json({ error: { code: "E_FORBIDDEN", message: "You are not allowed to do this.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 403 })) as unknown as typeof fetch;
    const client = createHttpMarketplaceClient({ fetchImpl: refusing, env: { MODERATION_URL: "http://moderation.invalid:5", TOKEN_WEB_TO_MODERATION: "m".repeat(32) } });
    const response = await createModerationRoutes({ client, webOrigin }).decide(post({ itemId: item.id, decision: "reject" }, { cookie: buyerCookie }));
    expect(response.status).toBe(403);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_FORBIDDEN");
  });

  it("NF-SEC-06 a foreign or missing Origin is refused before anything is called", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createModerationRoutes({ client, webOrigin });
    for (const origin of ["http://evil.invalid", null]) {
      const response = await routes.decide(post({ itemId: item.id, decision: "approve" }, { cookie: moderatorCookie }, origin));
      expect(response.status).toBe(403);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_ORIGIN");
    }
    expect(client.calls).toEqual([]);
  });

  it("NF-ZT-04 an actor field, an unknown field, a note over 500 characters, a bad id and bad JSON are E_VALIDATION and nothing is called", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createModerationRoutes({ client, webOrigin });
    const bad: unknown[] = [
      { itemId: item.id, decision: "approve", actor: "u-moderator-1" },
      { itemId: item.id, decision: "approve", decidedBy: "u1" },
      { itemId: item.id, decision: "maybe" },
      { itemId: item.id, decision: "approve", note: "n".repeat(501) },
      { itemId: "not-a-uuid", decision: "approve" },
      { decision: "approve" },
      "{not json",
    ];
    for (const payload of bad) {
      const response = await routes.decide(post(payload));
      expect(response.status, JSON.stringify(payload).slice(0, 60)).toBe(400);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_VALIDATION");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-10 a request without a cookie is E_UNAUTHENTICATED and moderation is unavailable gives E_UPSTREAM without upstream text", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["moderation"] });
    const routes = createModerationRoutes({ client, webOrigin });
    const none = await routes.decide(post({ itemId: item.id, decision: "approve" }, {}));
    expect(none.status).toBe(401);
    expect(client.calls).toEqual([]);
    const down = await routes.decide(post({ itemId: item.id, decision: "approve" }));
    expect(down.status).toBe(503);
    const body = errorBodySchema.parse(await down.json());
    expect(body.error.code).toBe("E_UPSTREAM");
    expect(JSON.stringify(body)).not.toMatch(/127\.0\.0\.1|token|stack/i);
  });

  it("F-WEB-10 a decision on an item that is already closed is E_CONFLICT", async () => {
    const routes = createModerationRoutes({ client: new FakeMarketplaceClient(), webOrigin });
    expect((await routes.decide(post({ itemId: item.id, decision: "approve" }))).status).toBe(200);
    const again = await routes.decide(post({ itemId: item.id, decision: "reject" }));
    expect(again.status).toBe(409);
    expect(errorBodySchema.parse(await again.json()).error.code).toBe("E_CONFLICT");
  });
});
