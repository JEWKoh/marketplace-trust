import fs from "node:fs";
import path from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpModerationClient as CatalogModerationClient } from "../../catalog/src/repositories/http-moderation-client.js";
import { listen as listenCatalog } from "../../catalog/src/server.js";
import { assembleApp as assembleCatalog, call as callCatalog, createListing, signedIn as catalogUser, validListing } from "../../catalog/tests/helpers/test-app.js";
import { MemoryListingRepository } from "../../catalog/tests/helpers/memory-listings.js";
import { seedCategories } from "../../catalog/src/domain/seed-data.js";
import type { Scorer as CatalogScorer } from "../../catalog/src/domain/ports.js";
import { HttpModerationClient as CommunityModerationClient } from "../../community/src/repositories/http-moderation-client.js";
import { listen as listenCommunity } from "../../community/src/server.js";
import type { Scorer as CommunityScorer } from "../../community/src/domain/ports.js";
import { MemoryMessageRepository } from "../../community/tests/helpers/memory-messages.js";
import {
  assembleApp as assembleCommunity,
  call as callCommunity,
  listingOf,
  reviewsPath,
  sendMessage,
  signedIn as communityUser,
  threadPath,
  writeReview,
} from "../../community/tests/helpers/test-app.js";
import { MemoryReviewRepository } from "../../community/tests/helpers/memory-reviews.js";
import { HttpOwnerClient } from "../../moderation/src/repositories/http-owner-client.js";
import { listen as listenModeration } from "../../moderation/src/server.js";
import { assembleApp as assembleModeration, call as callModeration, decisionPath, signedIn as moderationUser } from "../../moderation/tests/helpers/test-app.js";
import { MemoryQueueRepository } from "../../moderation/tests/helpers/memory-queue.js";
import { repoRoot } from "../helpers/repo-root.js";

// The three real services talk over real HTTP on loopback with real tokens. Only the databases (memory stores), the
// session service (fake identity) and trust (keyword scorers) are fakes. No PostgreSQL is needed.

const host = "127.0.0.1";

const catalogScorer: CatalogScorer = {
  score: async (input) => {
    if (input.title.includes("BLOCK")) return { status: "blocked", holdReason: "toxicity_model" };
    if (input.title.includes("HOLD")) return { status: "held", holdReason: "spam_model" };
    return { status: "published", holdReason: null };
  },
};

const communityScorer: CommunityScorer = {
  score: async (input) => {
    if (input.context === "review" && input.text.includes("MISMATCH")) return { status: "published", holdReason: null, disagreement: true };
    if (input.context === "review" && input.text.includes("HOLD")) return { status: "held", holdReason: "toxicity_model" };
    if (input.text.includes("BLOCK")) return { status: "blocked", holdReason: "toxicity_model" };
    if (input.text.includes("HOLD")) return { status: "held", holdReason: "spam_model" };
    return { status: "published", holdReason: null };
  },
};

/** The client of an owner. It counts the sends and points at moderation once that is known. */
class Lazy {
  target: { submit(item: never): Promise<void> } | null = null;
  submits = 0;
  async submit(item: never): Promise<void> {
    this.submits += 1;
    if (this.target === null) throw new Error("moderation is not set up");
    await this.target.submit(item);
  }
}

const lazyCatalog = new Lazy();
const lazyCommunity = new Lazy();

const catalogStore = new MemoryListingRepository();
catalogStore.categories.push(...seedCategories);
const catalogT = assembleCatalog(catalogStore, { scorer: catalogScorer, moderation: lazyCatalog as never });
const communityStore = new MemoryMessageRepository();
const communityT = assembleCommunity(communityStore, { scorer: communityScorer, moderation: lazyCommunity as never }, new MemoryReviewRepository());

const servers: Server[] = [];
let catalogUrl = "";
let communityUrl = "";
let moderationUrl = "";
let moderationPort = 0;
let moderationServer: Server | null = null;

const queue = new MemoryQueueRepository();
let moderationT!: ReturnType<typeof assembleModeration>;

function portOf(server: Server): number {
  return (server.address() as AddressInfo).port;
}

function closed(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}

beforeAll(async () => {
  const catalogServer = await listenCatalog(catalogT.app, { host, port: 0 });
  const communityServer = await listenCommunity(communityT.app, { host, port: 0 });
  servers.push(catalogServer, communityServer);
  catalogUrl = `http://${host}:${portOf(catalogServer)}`;
  communityUrl = `http://${host}:${portOf(communityServer)}`;
  moderationT = assembleModeration(queue, {
    owners: new HttpOwnerClient({
      catalog: { baseUrl: catalogUrl, token: catalogT.tokens.moderation },
      community: { baseUrl: communityUrl, token: communityT.tokens.moderation },
      orders: { baseUrl: `http://${host}:1`, token: "o".repeat(40) },
    }),
  });
  moderator = moderationUser(moderationT, "moderator", "Mona Moderator");
  moderationServer = await listenModeration(moderationT.app, { host, port: 0 });
  moderationPort = portOf(moderationServer);
  moderationUrl = `http://${host}:${moderationPort}`;
  lazyCatalog.target = new CatalogModerationClient({ baseUrl: moderationUrl, token: moderationT.tokens.catalog });
  lazyCommunity.target = new CommunityModerationClient({ baseUrl: moderationUrl, token: moderationT.tokens.community });
});

afterAll(async () => {
  for (const server of [...servers, ...(moderationServer ? [moderationServer] : [])]) await closed(server);
});

async function stopModeration(): Promise<void> {
  if (moderationServer) await closed(moderationServer);
  moderationServer = null;
}

async function startModeration(): Promise<void> {
  moderationServer = await listenModeration(moderationT.app, { host, port: moderationPort });
}

const sellerOfCatalog = catalogUser(catalogT, "seller", "Sana Seller");
const buyerOfCatalog = catalogUser(catalogT, "buyer", "Ben Buyer");
let moderator!: ReturnType<typeof moderationUser>;
const sellerOfCommunity = communityUser(communityT, "seller", "Sana Seller");
const buyerOfCommunity = communityUser(communityT, "buyer", "Ben Buyer");

describe("owners use the real moderation service (NF-FS-01, NF-FS-02)", () => {
  it("T-FS-001: [integration] a held listing and a held message reach the real queue and nobody else sees them", async () => {
    const listing = await createListing(catalogT, sellerOfCatalog, { title: "HOLD stoneware mug" });
    expect(listing.status).toBe("held");
    const mug = listingOf(communityT, sellerOfCommunity);
    const message = await sendMessage(communityT, buyerOfCommunity, mug, "HOLD me please");
    expect(message.status).toBe("held");
    const open = await callModeration(moderationT, "get", "/v1/queue", { cookie: moderator.cookie });
    expect(open.status).toBe(200);
    const rows = open.body.items as { sourceService: string; sourceType: string; sourceId: string; ownerStatus: string; reason: string; text: string; status: string }[];
    expect(rows.map((r) => [r.sourceService, r.sourceType, r.sourceId, r.ownerStatus, r.reason, r.status]).sort()).toEqual(
      [
        ["catalog", "listing", listing.id, "held", "spam_model", "open"],
        ["community", "message", message.id, "held", "spam_model", "open"],
      ].sort(),
    );
    expect(rows.find((r) => r.sourceType === "message")?.text).toBe("HOLD me please");
    // Other users see nothing of them (NF-FS-01).
    expect((await callCatalog(catalogT, "get", `/v1/listings/${listing.id}`, { cookie: buyerOfCatalog.cookie })).status).toBe(404);
    expect((await callCommunity(communityT, "get", threadPath(mug.id, buyerOfCommunity.userId), { cookie: sellerOfCommunity.cookie })).status).toBe(404);
  });

  it("T-FS-002: [integration] a decision of the moderator publishes or blocks the owner item and the owner sees the new status", async () => {
    const approved = await createListing(catalogT, sellerOfCatalog, { title: "HOLD kettle", description: "Enamel kettle, 1.2 litres." });
    const rejected = await createListing(catalogT, sellerOfCatalog, { title: "HOLD teapot", description: "Cast iron teapot." });
    const mug = listingOf(communityT, sellerOfCommunity);
    const message = await sendMessage(communityT, buyerOfCommunity, mug, "HOLD again");
    const items = (await callModeration(moderationT, "get", "/v1/queue", { cookie: moderator.cookie })).body.items as { id: string; sourceId: string }[];
    const idOf = (sourceId: string): string => items.find((i) => i.sourceId === sourceId)?.id ?? "";
    const approve = await callModeration(moderationT, "post", decisionPath(idOf(approved.id)), { cookie: moderator.cookie, body: { decision: "approve", note: "Looks fine" } });
    expect(approve.status).toBe(200);
    const reject = await callModeration(moderationT, "post", decisionPath(idOf(rejected.id)), { cookie: moderator.cookie, body: { decision: "reject" } });
    expect(reject.status).toBe(200);
    const publish = await callModeration(moderationT, "post", decisionPath(idOf(message.id)), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(publish.status).toBe(200);
    const statusOf = async (id: string): Promise<{ status: number; body: { status?: string } }> => {
      const res = await callCatalog(catalogT, "get", `/v1/listings/${id}`, { cookie: sellerOfCatalog.cookie });
      return { status: res.status, body: res.body as { status?: string } };
    };
    expect((await statusOf(approved.id)).body.status).toBe("published");
    expect((await statusOf(rejected.id)).body.status).toBe("blocked");
    expect((await callCatalog(catalogT, "get", `/v1/listings/${approved.id}`, { cookie: buyerOfCatalog.cookie })).status).toBe(200);
    expect((await callCatalog(catalogT, "get", `/v1/listings/${rejected.id}`, { cookie: buyerOfCatalog.cookie })).status).toBe(404);
    const thread = await callCommunity(communityT, "get", threadPath(mug.id, buyerOfCommunity.userId), { cookie: sellerOfCommunity.cookie });
    expect(thread.status).toBe(200);
    expect(thread.body.items.map((m: { body: string }) => m.body)).toEqual(["HOLD again"]);
    const audit = await callModeration(moderationT, "get", "/v1/audit", { cookie: moderator.cookie });
    expect(audit.body.total).toBe(3);
    expect(audit.body.items.map((e: { decision: string; actorName: string }) => [e.decision, e.actorName]).sort()).toEqual([
      ["approve", "Mona Moderator"],
      ["approve", "Mona Moderator"],
      ["reject", "Mona Moderator"],
    ]);
  });

  it("T-FS-002: [integration] an item that moderation decided is not sent again by the resend of its owner", async () => {
    const listing = await createListing(catalogT, sellerOfCatalog, { title: "HOLD sugar bowl", description: "Glazed sugar bowl." });
    const mug = listingOf(communityT, sellerOfCommunity);
    const message = await sendMessage(communityT, buyerOfCommunity, mug, "HOLD third");
    const items = (await callModeration(moderationT, "get", "/v1/queue", { cookie: moderator.cookie })).body.items as { id: string; sourceId: string }[];
    for (const sourceId of [listing.id, message.id]) {
      const id = items.find((i) => i.sourceId === sourceId)?.id ?? "";
      expect((await callModeration(moderationT, "post", decisionPath(id), { cookie: moderator.cookie, body: { decision: "reject" } })).status).toBe(200);
    }
    const before = [lazyCatalog.submits, lazyCommunity.submits];
    await catalogT.service.resendDue();
    await communityT.service.resendDue();
    expect([lazyCatalog.submits, lazyCommunity.submits]).toEqual(before);
  });

  it("T-FS-003: [integration] a stopped moderation service leaves held items held and they are resent once it is back", async () => {
    await stopModeration();
    const listing = await createListing(catalogT, sellerOfCatalog, { title: "HOLD bread bin", description: "Steel bread bin." });
    const mug = listingOf(communityT, sellerOfCommunity);
    const message = await sendMessage(communityT, buyerOfCommunity, mug, "HOLD while stopped");
    expect(listing.status).toBe("held");
    expect(message.status).toBe("held");
    // Held, not queued, and invisible to others while moderation is away.
    await catalogT.service.resendDue();
    await communityT.service.resendDue();
    expect((await callCatalog(catalogT, "get", `/v1/listings/${listing.id}`, { cookie: buyerOfCatalog.cookie })).status).toBe(404);
    expect((await callCommunity(communityT, "get", threadPath(mug.id, buyerOfCommunity.userId), { cookie: sellerOfCommunity.cookie })).status).toBe(404);
    expect(queue.rows.some((r) => r.sourceId === listing.id || r.sourceId === message.id)).toBe(false);
    await startModeration();
    await catalogT.service.resendDue();
    await communityT.service.resendDue();
    const found = queue.rows.filter((r) => r.sourceId === listing.id || r.sourceId === message.id);
    expect(found.map((r) => [r.sourceService, r.sourceType, r.ownerStatus, r.status]).sort()).toEqual([
      ["catalog", "listing", "held", "open"],
      ["community", "message", "held", "open"],
    ]);
    // Another resend makes no second item.
    const submits = [lazyCatalog.submits, lazyCommunity.submits];
    await catalogT.service.resendDue();
    await communityT.service.resendDue();
    expect([lazyCatalog.submits, lazyCommunity.submits]).toEqual(submits);
    expect(queue.rows.filter((r) => r.sourceId === listing.id || r.sourceId === message.id)).toHaveLength(2);
  });

  it("T-FS-004: [integration] an owner that is stopped when the moderator decides keeps the item open and the decision can be retried", async () => {
    const listing = await createListing(catalogT, sellerOfCatalog, { title: "HOLD biscuit tin", description: "Tin for biscuits." });
    const item = (await callModeration(moderationT, "get", "/v1/queue", { cookie: moderator.cookie })).body.items.find((i: { sourceId: string }) => i.sourceId === listing.id) as { id: string };
    const owner = servers[0];
    if (!owner) throw new Error("catalog server missing");
    const catalogPort = portOf(owner);
    await closed(owner);
    const failed = await callModeration(moderationT, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(failed.status).toBe(503);
    expect(failed.body.error.code).toBe("E_UPSTREAM");
    expect((await callModeration(moderationT, "get", `/v1/queue/${item.id}`, { cookie: moderator.cookie })).body.status).toBe("open");
    servers[0] = await listenCatalog(catalogT.app, { host, port: catalogPort });
    const retried = await callModeration(moderationT, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(retried.status).toBe(200);
    expect((await callCatalog(catalogT, "get", `/v1/listings/${listing.id}`, { cookie: buyerOfCatalog.cookie })).status).toBe(200);
  });
});

describe("reviews reach the real queue (F-COM-08, F-COM-09)", () => {
  it("T-FS-001: [integration] a held review and a published review whose stars and text disagree reach the real queue, and a decision changes their status", async () => {
    const mug = listingOf(communityT, sellerOfCommunity);
    const held = await writeReview(communityT, buyerOfCommunity, mug, "HOLD this review", 4);
    expect(held.status).toBe("held");
    const other = communityUser(communityT, "buyer", "Carl Buyer");
    const mismatch = await writeReview(communityT, other, mug, "MISMATCH great but I hate it", 5);
    expect(mismatch.status).toBe("published");
    const items = (await callModeration(moderationT, "get", "/v1/queue", { cookie: moderator.cookie })).body.items as { id: string; sourceId: string; sourceType: string; priority: string; ownerStatus: string }[];
    const heldItem = items.find((i) => i.sourceId === held.id);
    const mismatchItem = items.find((i) => i.sourceId === mismatch.id);
    expect(heldItem).toMatchObject({ sourceType: "review", priority: "normal", ownerStatus: "held" });
    expect(mismatchItem).toMatchObject({ sourceType: "review", priority: "low", ownerStatus: "published" });
    // Before the decision only the published review is public.
    expect((await callCommunity(communityT, "get", reviewsPath(mug.id))).body.items.map((r: { id: string }) => r.id)).toEqual([mismatch.id]);
    expect((await callModeration(moderationT, "post", decisionPath(heldItem?.id ?? ""), { cookie: moderator.cookie, body: { decision: "approve" } })).status).toBe(200);
    expect((await callModeration(moderationT, "post", decisionPath(mismatchItem?.id ?? ""), { cookie: moderator.cookie, body: { decision: "reject", note: "Misleading" } })).status).toBe(200);
    const visible = (await callCommunity(communityT, "get", reviewsPath(mug.id))).body.items.map((r: { id: string }) => r.id);
    expect(visible).toEqual([held.id]);
    const submits = lazyCommunity.submits;
    await communityT.service.resendDue();
    expect(lazyCommunity.submits).toBe(submits);
  });
});

describe("no code path skips the queue (NF-FS-01)", () => {
  const read = (file: string): string => fs.readFileSync(path.join(repoRoot, file), "utf8");

  it("T-FS-001: [integration] catalog and community start with the real moderation client and have no switch that turns the queue off", () => {
    for (const service of ["catalog", "community"]) {
      const main = read(`${service}/src/main.ts`);
      expect(main, service).toContain("new HttpModerationClient(");
      expect(main, service).toContain("moderationUrl");
      expect(main, service).toContain("moderationToken");
      const files = fs.readdirSync(path.join(repoRoot, service, "src"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
      for (const file of files) {
        const text = read(`${service}/src/${file}`);
        expect(text, `${service}/${file}`).not.toMatch(/FakeModeration|NoopModeration|noop|SKIP_MODERATION|MODERATION_(OFF|DISABLED|ENABLED)|moderation\s*\?\?|moderation\s*=\s*undefined/i);
      }
    }
  });

  it("T-FS-001: [integration] the owners can only hand an item to the queue through the client, which checks the answer of moderation", () => {
    expect(validListing.title).toBeTruthy();
    for (const service of ["catalog", "community"]) {
      const client = read(`${service}/src/repositories/http-moderation-client.ts`);
      expect(client, service).toContain('path: "/internal/v1/queue"');
      expect(client, service).toContain("queueItemResponse");
      expect(read(`${service}/src/domain/schemas.ts`), service).not.toMatch(/queueItemResponse\s*=\s*z\.looseObject\(\{\}\)/);
    }
  });
});
