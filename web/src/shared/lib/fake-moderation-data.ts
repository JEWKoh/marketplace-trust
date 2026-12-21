import type { QueueItem } from "./marketplace-client";

/** The moderator of the fake client. Any other user is refused by the fake as the real service would refuse them. */
export const fakeModeratorId = "u-moderator-1";
export const fakeModeratorName = "Moderator One";

const base = { status: "open", decidedAt: null, decidedBy: null, note: null } as const;

/** Three open items: a flagged listing, a blocked message and a published review that is flagged at low priority. Oldest first. */
export const fakeQueueItems: readonly QueueItem[] = [
  {
    ...base,
    id: "9a1e5c3a-0f1b-4d2e-8a77-000000000001",
    sourceService: "catalog",
    sourceType: "listing",
    sourceId: "7c1d9e22-4b6f-4a58-8d0e-000000000001",
    ownerStatus: "held",
    priority: "normal",
    text: "Cheap designer watches, click here to buy now",
    checks: { spam: 0.93 },
    reason: "spam_model",
    createdAt: "2026-12-20T10:00:00.000Z",
  },
  {
    ...base,
    id: "9a1e5c3a-0f1b-4d2e-8a77-000000000002",
    sourceService: "community",
    sourceType: "message",
    sourceId: "7c1d9e22-4b6f-4a58-8d0e-000000000002",
    ownerStatus: "blocked",
    priority: "normal",
    text: "You are an idiot <script>alert(1)</script> <img src=x onerror=alert(2)>",
    checks: { toxicity: 0.95 },
    reason: "toxicity_model",
    createdAt: "2026-12-20T11:00:00.000Z",
  },
  {
    ...base,
    id: "9a1e5c3a-0f1b-4d2e-8a77-000000000003",
    sourceService: "community",
    sourceType: "review",
    sourceId: "7c1d9e22-4b6f-4a58-8d0e-000000000003",
    ownerStatus: "published",
    priority: "low",
    text: "Great product, I hate it and it broke on day one",
    checks: {},
    reason: "rating_text_mismatch",
    createdAt: "2026-12-20T09:00:00.000Z",
  },
];
