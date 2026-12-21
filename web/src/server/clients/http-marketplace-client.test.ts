import { describe, expect, it } from "vitest";
import { runMarketplaceClientContract } from "../../../tests/helpers/marketplace-client-contract";
import { catalogStubFetch } from "../../../tests/helpers/catalog-stub-fetch";
import { fakeListings, fakeSessionCookie } from "../../shared/lib/fake-catalog-data";
import { createHttpMarketplaceClient } from "./http-marketplace-client";

const urls = {
  IDENTITY_URL: "http://identity.invalid:1",
  CATALOG_URL: "http://catalog.invalid:2",
  TOKEN_WEB_TO_CATALOG: "t".repeat(32),
  TOKEN_WEB_TO_ORDERS: "o".repeat(32),
  TOKEN_WEB_TO_COMMUNITY: "c".repeat(32),
  COMMUNITY_URL: "http://community.invalid:3",
  ORDERS_URL: "http://orders.invalid:4",
  MODERATION_URL: "http://moderation.invalid:5",
};

const answering = catalogStubFetch();
const refusing = (async () => {
  throw new TypeError("fetch failed");
}) as unknown as typeof fetch;

runMarketplaceClientContract("http client with a stubbed fetch", (scenario) =>
  createHttpMarketplaceClient({ fetchImpl: scenario === "up" ? answering : refusing, env: urls }),
);

describe("http MarketplaceClient", () => {
  it("T-WEB-047 a health answer with a wrong body is unavailable", async () => {
    const wrong = (async () => Response.json({ status: "ok", version: "1.2.3" })) as unknown as typeof fetch;
    const client = createHttpMarketplaceClient({ fetchImpl: wrong, env: urls });
    expect(await client.getServiceHealth("catalog")).toEqual({ kind: "unavailable" });
  });

  it("F-WEB-20 the health call sends no token", async () => {
    const seen: Headers[] = [];
    const spy = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      return Response.json({ status: "ok" });
    }) as unknown as typeof fetch;
    await createHttpMarketplaceClient({ fetchImpl: spy, env: urls }).getServiceHealth("orders");
    expect(seen[0]?.has("authorization")).toBe(false);
  });
});

describe("http MarketplaceClient, catalog calls (F-WEB-03..F-WEB-08)", () => {
  const listing = fakeListings[0]!;

  function recorder(answer: () => Response): { fetchImpl: typeof fetch; seen: { url: URL; headers: Headers; method: string; body: unknown }[] } {
    const seen: { url: URL; headers: Headers; method: string; body: unknown }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: new URL(String(input)), headers: new Headers(init?.headers), method: init?.method ?? "GET", body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
      return answer();
    }) as unknown as typeof fetch;
    return { fetchImpl, seen };
  }

  it("T-WEB-007 the home feed asks for feed=home with the catalog token and no cookie", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json({ items: [], page: 1, pageSize: 12, total: 0 }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env: urls }).getHomeFeed()).toEqual({ kind: "ok", data: { items: [], page: 1, pageSize: 12, total: 0 } });
    expect(seen[0]!.url.pathname + seen[0]!.url.search).toBe("/v1/listings?feed=home");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${"t".repeat(32)}`);
    expect(seen[0]?.headers.has("x-user-cookie")).toBe(false);
  });

  it("T-WEB-010 a search sends only the filters that are set, with prices in cents", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json({ items: [], page: 2, pageSize: 12, total: 0 }));
    await createHttpMarketplaceClient({ fetchImpl, env: urls }).searchListings({ q: "mug & cup", category: "home", minPrice: 500, maxPrice: 3000, sort: "price_asc", page: 2 });
    expect(Object.fromEntries(seen[0]!.url.searchParams)).toEqual({ q: "mug & cup", category: "home", minPrice: "500", maxPrice: "3000", sort: "price_asc", page: "2" });
    await createHttpMarketplaceClient({ fetchImpl, env: urls }).searchListings({});
    expect(seen[1]?.url.search).toBe("");
  });

  it("T-WEB-014 the listing call forwards the cookie of the viewer as X-User-Cookie", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json(listing));
    const cookie = fakeSessionCookie(listing.sellerId);
    await createHttpMarketplaceClient({ fetchImpl, env: urls }).getListing(listing.id, cookie);
    expect(seen[0]?.url.pathname).toBe(`/v1/listings/${listing.id}`);
    expect(seen[0]?.headers.get("x-user-cookie")).toBe(cookie);
  });

  it("F-WEB-06 the seller listing call uses the seller path and a page", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json({ items: [], page: 3, pageSize: 12, total: 0 }));
    await createHttpMarketplaceClient({ fetchImpl, env: urls }).getSellerListings("u1Qk3", 3);
    expect(seen[0]!.url.pathname + seen[0]!.url.search).toBe("/v1/sellers/u1Qk3/listings?page=3");
  });

  it("F-WEB-08 own listings need the cookie, and create, update and archive send it", async () => {
    const own = { ...listing, status: "held", holdReason: "trust_unavailable" };
    const { fetchImpl, seen } = recorder(() => Response.json(own));
    const client = createHttpMarketplaceClient({ fetchImpl, env: urls });
    const cookie = fakeSessionCookie(listing.sellerId);
    const input = { title: "Mug", description: "A mug.", priceCents: 1800, categorySlug: "home", pictureKey: "mug" } as const;
    await client.createListing(cookie, input, { clientIp: "203.0.113.9" });
    await client.updateListing(cookie, listing.id, { title: "Mug 2" }, {});
    await client.archiveListing(cookie, listing.id, {});
    expect(seen.map((call) => `${call.method} ${call.url.pathname}`)).toEqual(["POST /v1/listings", `PATCH /v1/listings/${listing.id}`, `POST /v1/listings/${listing.id}/archive`]);
    expect(seen[0]?.body).toEqual(input);
    expect(seen[0]?.headers.get("x-user-cookie")).toBe(cookie);
    expect(seen[0]?.headers.get("x-client-ip")).toBe("203.0.113.9");
    for (const call of seen) expect(call.headers.get("x-user-cookie")).toBe(cookie);
  });

  it("T-WEB-047 an answer that breaks the listing schema is unavailable", async () => {
    const { fetchImpl } = recorder(() => Response.json({ ...listing, sellerSecret: "x" }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env: urls }).getListing(listing.id)).toEqual({ kind: "unavailable" });
  });

  it("T-WEB-014 a refusal passes on the code and the safe message only", async () => {
    const { fetchImpl } = recorder(() => Response.json({ error: { code: "E_NOT_FOUND", message: "We could not find that.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 404 }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env: urls }).getListing(listing.id)).toEqual({ kind: "error", error: { code: "E_NOT_FOUND", message: "We could not find that." } });
  });
});

describe("http MarketplaceClient, community calls (F-WEB-12)", () => {
  const message = { id: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", listingId: "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e", buyerId: "u-buyer-1", senderId: "u-buyer-1", body: "Hello", status: "published", createdAt: "2026-01-01T00:00:00.000Z" };

  function recorder(answer: () => Response) {
    const seen: { url: URL; headers: Headers; method: string; body: unknown }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: new URL(String(input)), headers: new Headers(init?.headers), method: init?.method ?? "GET", body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
      return answer();
    }) as unknown as typeof fetch;
    return { fetchImpl, seen };
  }

  it("T-WEB-028 sending posts the body to community with the community token and the cookie", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json(message, { status: 201 }));
    const result = await createHttpMarketplaceClient({ fetchImpl, env: urls }).sendMessage("sid=abc", { listingId: message.listingId, body: "Hello" }, { clientIp: "203.0.113.9" });
    expect(result).toEqual({ kind: "ok", data: message });
    expect(seen[0]!.method).toBe("POST");
    expect(seen[0]!.url.origin + seen[0]!.url.pathname).toBe("http://community.invalid:3/v1/messages");
    expect(seen[0]!.body).toEqual({ listingId: message.listingId, body: "Hello" });
    expect(seen[0]!.headers.get("authorization")).toBe(`Bearer ${"c".repeat(32)}`);
    expect(seen[0]!.headers.get("x-user-cookie")).toBe("sid=abc");
    expect(seen[0]!.headers.get("x-client-ip")).toBe("203.0.113.9");
  });

  it("T-WEB-029 the inbox and a thread are read with the page and the ids encoded", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json({ items: [], page: 2, pageSize: 20, total: 0 }));
    const client = createHttpMarketplaceClient({ fetchImpl, env: urls });
    expect(await client.getInbox("sid=abc", 2)).toEqual({ kind: "ok", data: { items: [], page: 2, pageSize: 20, total: 0 } });
    expect(seen[0]!.url.pathname + seen[0]!.url.search).toBe("/v1/inbox?page=2");
    await client.getThread("sid=abc", message.listingId, "u-buyer-1", 3);
    expect(seen[1]!.url.pathname + seen[1]!.url.search).toBe(`/v1/threads/${message.listingId}/u-buyer-1/messages?page=3`);
  });

  it("NF-ZT-08 a message with a field that the contract does not have is unavailable", async () => {
    const { fetchImpl } = recorder(() => Response.json({ ...message, holdReason: "toxicity_model" }, { status: 201 }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env: urls }).sendMessage("sid=abc", { listingId: message.listingId, body: "Hello" })).toEqual({ kind: "unavailable" });
  });

  it("F-WEB-12 an error body of community is an error result", async () => {
    const { fetchImpl } = recorder(() => Response.json({ error: { code: "E_NOT_FOUND", message: "We could not find that.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } }, { status: 404 }));
    const result = await createHttpMarketplaceClient({ fetchImpl, env: urls }).getThread("sid=abc", message.listingId, "u-buyer-1");
    expect(result).toEqual({ kind: "error", error: { code: "E_NOT_FOUND", message: "We could not find that." } });
  });
});

describe("http MarketplaceClient, review calls (F-WEB-17..F-WEB-19)", () => {
  const listingId = "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e";
  const review = { id: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", listingId, authorName: "Bea Buyer", stars: 5, body: "Lovely", sentimentLabel: "positive", status: "published", createdAt: "2026-01-01T00:00:00.000Z" };
  const summary = { count: 1, averageStars: 5, positive: 1, mixed: 0, negative: 0, positiveShare: 1, fewReviews: true };

  function recorder(answer: () => Response) {
    const seen: { url: URL; headers: Headers; method: string; body: unknown }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: new URL(String(input)), headers: new Headers(init?.headers), method: init?.method ?? "GET", body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
      return answer();
    }) as unknown as typeof fetch;
    return { fetchImpl, seen };
  }

  it("T-WEB-042 creating posts the review with the community token and the cookie", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json(review, { status: 201 }));
    const result = await createHttpMarketplaceClient({ fetchImpl, env: urls }).createReview("sid=abc", { listingId, stars: 5, body: "Lovely" }, { clientIp: "203.0.113.9" });
    expect(result).toEqual({ kind: "ok", data: review });
    expect(seen[0]!.method).toBe("POST");
    expect(seen[0]!.url.pathname).toBe("/v1/reviews");
    expect(seen[0]!.body).toEqual({ listingId, stars: 5, body: "Lovely" });
    expect(seen[0]!.headers.get("authorization")).toBe(`Bearer ${"c".repeat(32)}`);
    expect(seen[0]!.headers.get("x-user-cookie")).toBe("sid=abc");
  });

  it("T-WEB-039 the list, the two summaries, the eligibility and the trend are read from their paths", async () => {
    const answers: unknown[] = [
      { items: [review], page: 2, pageSize: 10, total: 11 },
      summary,
      summary,
      { eligible: true, reason: "ok" },
      { weeks: Array.from({ length: 8 }, (_, index) => ({ weekStart: new Date(Date.UTC(2026, 0, 5 + index * 7)).toISOString().slice(0, 10), count: 0 })) },
    ];
    let call = 0;
    const { fetchImpl, seen } = recorder(() => Response.json(answers[call++]));
    const client = createHttpMarketplaceClient({ fetchImpl, env: urls });
    expect((await client.getListingReviews(listingId, 2)).kind).toBe("ok");
    expect((await client.getListingReviewSummary(listingId)).kind).toBe("ok");
    expect((await client.getSellerReviewSummary("u-seller-1")).kind).toBe("ok");
    expect(await client.getReviewEligibility("sid=abc", listingId)).toEqual({ kind: "ok", data: { eligible: true, reason: "ok" } });
    expect((await client.getSentimentTrend("sid=abc", "u-seller-1")).kind).toBe("ok");
    expect(seen.map((entry) => entry.url.pathname + entry.url.search)).toEqual([
      `/v1/listings/${listingId}/reviews?page=2`,
      `/v1/listings/${listingId}/review-summary`,
      "/v1/sellers/u-seller-1/review-summary",
      `/v1/listings/${listingId}/review-eligibility`,
      "/v1/sellers/u-seller-1/sentiment-trend",
    ]);
    expect(seen[3]!.headers.get("x-user-cookie")).toBe("sid=abc");
  });

  it("NF-ZT-08 a review with a hold reason, a summary with an extra field and a trend with 7 weeks are unavailable", async () => {
    const client = (body: unknown) => createHttpMarketplaceClient({ fetchImpl: recorder(() => Response.json(body, { status: 201 })).fetchImpl, env: urls });
    expect(await client({ ...review, holdReason: "toxicity_model" }).createReview("sid=abc", { listingId, stars: 5, body: "Lovely" })).toEqual({ kind: "unavailable" });
    expect(await client({ ...summary, pPositive: 0.9 }).getListingReviewSummary(listingId)).toEqual({ kind: "unavailable" });
    expect(await client({ weeks: [{ weekStart: "2026-01-05", count: 0 }] }).getSentimentTrend("sid=abc", "u-seller-1")).toEqual({ kind: "unavailable" });
  });

  it("T-WEB-045 a trend of 8 weeks is accepted", async () => {
    const weeks = Array.from({ length: 8 }, (_, index) => ({ weekStart: new Date(Date.UTC(2026, 0, 5 + index * 7)).toISOString().slice(0, 10), count: index, ...(index === 0 ? {} : { positiveShare: 0.5 }) }));
    const { fetchImpl } = recorder(() => Response.json({ weeks }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env: urls }).getSentimentTrend("sid=abc", "u-seller-1")).toEqual({ kind: "ok", data: { weeks } });
  });

  it("F-WEB-18 an error body of community is an error result", async () => {
    const { fetchImpl } = recorder(() => Response.json({ error: { code: "E_FORBIDDEN", message: "You are not allowed to do this.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 403 }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env: urls }).createReview("sid=abc", { listingId, stars: 5, body: "Lovely" })).toEqual({ kind: "error", error: { code: "E_FORBIDDEN", message: "You are not allowed to do this." } });
  });
});

describe("http MarketplaceClient, moderation calls (F-WEB-10)", () => {
  const item = {
    id: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e",
    sourceService: "catalog",
    sourceType: "listing",
    sourceId: "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e",
    ownerStatus: "held",
    priority: "normal",
    status: "open",
    text: "Cheap watches",
    checks: { spam: 0.93 },
    reason: "spam_model",
    createdAt: "2026-12-20T18:28:20.833Z",
    decidedAt: null,
    decidedBy: null,
    note: null,
  };

  function recorder(answer: () => Response) {
    const seen: { url: URL; headers: Headers; method: string; body: unknown }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: new URL(String(input)), headers: new Headers(init?.headers), method: init?.method ?? "GET", body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
      return answer();
    }) as unknown as typeof fetch;
    return { fetchImpl, seen };
  }

  const env = { ...urls, TOKEN_WEB_TO_MODERATION: "m".repeat(32) };

  it("T-WEB-023 the queue, an item decision and the audit log use their paths, the moderation token and the cookie", async () => {
    const answers: unknown[] = [
      { items: [item], page: 2, pageSize: 20, total: 21 },
      { ...item, status: "approved", decidedAt: "2026-12-20T18:40:00.000Z", decidedBy: "u-moderator-1", note: "Fine" },
      { items: [], page: 1, pageSize: 20, total: 0 },
    ];
    let call = 0;
    const { fetchImpl, seen } = recorder(() => Response.json(answers[call++]));
    const client = createHttpMarketplaceClient({ fetchImpl, env });
    expect((await client.getModerationQueue("sid=abc", 2)).kind).toBe("ok");
    expect(await client.decideQueueItem("sid=abc", item.id, { decision: "approve", note: "Fine" }, { clientIp: "203.0.113.9" })).toMatchObject({ kind: "ok", data: { status: "approved" } });
    expect((await client.getModerationAudit("sid=abc")).kind).toBe("ok");
    expect(seen.map((entry) => [entry.method, entry.url.origin + entry.url.pathname + entry.url.search])).toEqual([
      ["GET", "http://moderation.invalid:5/v1/queue?page=2"],
      ["POST", `http://moderation.invalid:5/v1/queue/${item.id}/decision`],
      ["GET", "http://moderation.invalid:5/v1/audit"],
    ]);
    expect(seen[1]!.body).toEqual({ decision: "approve", note: "Fine" });
    for (const entry of seen) {
      expect(entry.headers.get("authorization")).toBe(`Bearer ${"m".repeat(32)}`);
      expect(entry.headers.get("x-user-cookie")).toBe("sid=abc");
    }
    expect(seen[1]!.headers.get("x-client-ip")).toBe("203.0.113.9");
  });

  it("NF-ZT-08 a queue item with an extra field, a wrong priority or a page of 21 items is unavailable", async () => {
    const client = (body: unknown) => createHttpMarketplaceClient({ fetchImpl: recorder(() => Response.json(body)).fetchImpl, env });
    expect(await client({ items: [{ ...item, owner: "x" }], page: 1, pageSize: 20, total: 1 }).getModerationQueue("sid=abc")).toEqual({ kind: "unavailable" });
    expect(await client({ items: [{ ...item, priority: "urgent" }], page: 1, pageSize: 20, total: 1 }).getModerationQueue("sid=abc")).toEqual({ kind: "unavailable" });
    expect(await client({ items: Array.from({ length: 21 }, () => item), page: 1, pageSize: 20, total: 21 }).getModerationQueue("sid=abc")).toEqual({ kind: "unavailable" });
  });

  it("F-WEB-10 an error body of moderation is an error result and a missing token is unavailable", async () => {
    const { fetchImpl } = recorder(() => Response.json({ error: { code: "E_UPSTREAM", message: "The change could not be applied. The item is still open.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 503 }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env }).decideQueueItem("sid=abc", item.id, { decision: "reject" })).toEqual({
      kind: "error",
      error: { code: "E_UPSTREAM", message: "The change could not be applied. The item is still open." },
    });
    expect(await createHttpMarketplaceClient({ fetchImpl, env: urls }).getModerationQueue("sid=abc")).toEqual({ kind: "unavailable" });
  });
});
