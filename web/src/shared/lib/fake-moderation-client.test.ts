import { describe, expect, it } from "vitest";
import { fakeSessionCookie } from "./fake-catalog-data";
import { fakeModeratorId, fakeQueueItems } from "./fake-moderation-data";
import { FakeMarketplaceClient } from "./fake-marketplace-client";

const moderatorCookie = fakeSessionCookie(fakeModeratorId);
const buyerCookie = fakeSessionCookie("u-buyer-1");

describe("FakeMarketplaceClient, moderation calls (F-WEB-10)", () => {
  it("F-WEB-10 a moderator reads the open queue, normal priority first, then low, oldest first", async () => {
    const queue = await new FakeMarketplaceClient().getModerationQueue(moderatorCookie);
    expect(queue.kind === "ok" && queue.data.items.map((item) => item.priority)).toEqual(["normal", "normal", "low"]);
    expect(queue.kind === "ok" && queue.data).toMatchObject({ page: 1, pageSize: 20, total: 3 });
  });

  it("NF-ZT-11 a buyer, no cookie and a moderator who is not signed in are refused like the service refuses them", async () => {
    const client = new FakeMarketplaceClient();
    expect(await client.getModerationQueue(buyerCookie)).toEqual({ kind: "error", error: { code: "E_FORBIDDEN", message: "You are not allowed to do this." } });
    expect(await client.getModerationQueue("nope")).toMatchObject({ kind: "error", error: { code: "E_UNAUTHENTICATED" } });
    expect(await client.decideQueueItem(buyerCookie, fakeQueueItems[0]!.id, { decision: "approve" })).toMatchObject({ kind: "error", error: { code: "E_FORBIDDEN" } });
    expect(await client.getModerationAudit(buyerCookie)).toMatchObject({ kind: "error", error: { code: "E_FORBIDDEN" } });
  });

  it("F-WEB-10 a decision closes the item, keeps the note and writes one audit entry with the moderator from the session", async () => {
    const client = new FakeMarketplaceClient();
    const decided = await client.decideQueueItem(moderatorCookie, fakeQueueItems[0]!.id, { decision: "approve", note: "Looks fine" });
    expect(decided).toMatchObject({ kind: "ok", data: { id: fakeQueueItems[0]!.id, status: "approved", note: "Looks fine", decidedBy: fakeModeratorId } });
    const queue = await client.getModerationQueue(moderatorCookie);
    expect(queue.kind === "ok" && queue.data.total).toBe(2);
    const audit = await client.getModerationAudit(moderatorCookie);
    expect(audit.kind === "ok" && audit.data.items).toHaveLength(1);
    expect(audit.kind === "ok" && audit.data.items[0]).toMatchObject({ actorUserId: fakeModeratorId, decision: "approve", outcome: "published", itemId: fakeQueueItems[0]!.id });
    expect(await client.decideQueueItem(moderatorCookie, fakeQueueItems[0]!.id, { decision: "reject" })).toMatchObject({ kind: "error", error: { code: "E_CONFLICT" } });
    expect(await client.decideQueueItem(moderatorCookie, "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", { decision: "reject" })).toMatchObject({ kind: "error", error: { code: "E_NOT_FOUND" } });
  });

  it("F-WEB-10 when moderation cannot be reached every call is unavailable and none throws", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["moderation"] });
    expect(await client.getModerationQueue(moderatorCookie)).toEqual({ kind: "unavailable" });
    expect(await client.decideQueueItem(moderatorCookie, fakeQueueItems[0]!.id, { decision: "approve" })).toEqual({ kind: "unavailable" });
    expect(await client.getModerationAudit(moderatorCookie)).toEqual({ kind: "unavailable" });
  });
});
