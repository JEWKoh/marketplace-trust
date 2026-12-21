import { describe, expect, it } from "vitest";
import type { NewAudit, NewQueueItem, QueueRepository } from "../../src/domain/ports.js";

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function item(n: number, overrides: Partial<NewQueueItem> = {}): NewQueueItem {
  return {
    id: id(n),
    sourceService: "catalog",
    sourceType: "listing",
    sourceId: id(1000 + n),
    ownerStatus: "held",
    priority: "normal",
    textCopy: `text ${n}`,
    checks: { spam: 0.9 },
    reason: "spam_model",
    createdAt: new Date(Date.UTC(2026, 11, 20, 10, n)),
    ...overrides,
  };
}

function audit(at: Date, decision: "approve" | "reject" = "approve"): NewAudit {
  return { at, actorUserId: "mod1", actorName: "Mona Moderator", action: "decide", decision, note: "ok", outcome: decision === "approve" ? "published" : "blocked" };
}

/** The same checks for the memory store and the PostgreSQL store (T-COD-002). `make` gives an empty store. */
export function queueStoreSuite(label: string, make: () => Promise<QueueRepository>): void {
  describe(`queue store: ${label}`, () => {
    it("T-COD-002: [moderation] a new item is stored once per owner, type and source id", async () => {
      const queue = await make();
      const first = await queue.insertIfNew(item(1));
      expect(first.created).toBe(true);
      expect(first.item).toMatchObject({ id: id(1), status: "open", decidedAt: null, decidedBy: null, note: null, checks: { spam: 0.9 }, textCopy: "text 1" });
      const again = await queue.insertIfNew(item(2, { sourceId: item(1).sourceId, textCopy: "other" }));
      expect(again.created).toBe(false);
      expect(again.item.id).toBe(id(1));
      expect(again.item.textCopy).toBe("text 1");
      const otherType = await queue.insertIfNew(item(3, { sourceId: item(1).sourceId, sourceService: "community", sourceType: "message" }));
      expect(otherType.created).toBe(true);
      expect((await queue.listOpen(1, 20)).total).toBe(2);
    });

    it("T-COD-002: [moderation] open items come normal first, then low, oldest first, and pages are cut", async () => {
      const queue = await make();
      await queue.insertIfNew(item(1, { priority: "low" }));
      await queue.insertIfNew(item(3));
      await queue.insertIfNew(item(2));
      await queue.insertIfNew(item(4, { priority: "low" }));
      const all = await queue.listOpen(1, 20);
      expect(all.items.map((r) => r.id)).toEqual([id(2), id(3), id(1), id(4)]);
      expect(all.total).toBe(4);
      expect((await queue.listOpen(2, 3)).items.map((r) => r.id)).toEqual([id(4)]);
      expect(await queue.findById(id(9))).toBeNull();
      expect((await queue.findById(id(3)))?.priority).toBe("normal");
    });

    it("T-COD-002: [moderation] closing an item writes the audit entry with it and cannot be repeated", async () => {
      const queue = await make();
      await queue.insertIfNew(item(1));
      await queue.insertIfNew(item(2));
      const at = new Date(Date.UTC(2026, 11, 21, 9, 0));
      const closed = await queue.close(id(1), { status: "approved", decidedAt: at, decidedBy: "mod1", note: "ok" }, audit(at));
      expect(closed).toMatchObject({ id: id(1), status: "approved", decidedBy: "mod1", note: "ok" });
      expect(closed?.decidedAt?.toISOString()).toBe(at.toISOString());
      expect(await queue.close(id(1), { status: "rejected", decidedAt: at, decidedBy: "mod2", note: null }, audit(at, "reject"))).toBeNull();
      expect(await queue.close(id(9), { status: "rejected", decidedAt: at, decidedBy: "mod2", note: null }, audit(at, "reject"))).toBeNull();
      expect((await queue.listOpen(1, 20)).items.map((r) => r.id)).toEqual([id(2)]);
      const log = await queue.listAudit(1, 20);
      expect(log.total).toBe(1);
      expect(log.items[0]).toMatchObject({ itemId: id(1), actorUserId: "mod1", actorName: "Mona Moderator", decision: "approve", outcome: "published", note: "ok" });
    });

    it("T-COD-002: [moderation] the audit log is newest first and paged", async () => {
      const queue = await make();
      for (const n of [1, 2, 3]) await queue.insertIfNew(item(n));
      for (const n of [1, 2, 3]) {
        const at = new Date(Date.UTC(2026, 11, 21, 9, n));
        await queue.close(id(n), { status: "rejected", decidedAt: at, decidedBy: "mod1", note: null }, audit(at, "reject"));
      }
      const page = await queue.listAudit(1, 2);
      expect(page.total).toBe(3);
      expect(page.items.map((e) => e.itemId)).toEqual([id(3), id(2)]);
      expect((await queue.listAudit(2, 2)).items.map((e) => e.itemId)).toEqual([id(1)]);
    });
  });
}
