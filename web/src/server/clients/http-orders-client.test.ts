import { describe, expect, it } from "vitest";
import { responseSchema as orderPageSchema } from "../../../../contracts/orders/orders-list.schema";
import { createHttpMarketplaceClient } from "./http-marketplace-client";
import { fakeSessionCookie } from "../../shared/lib/fake-catalog-data";

const env = { IDENTITY_URL: "http://identity.invalid:1", CATALOG_URL: "http://catalog.invalid:2", ORDERS_URL: "http://orders.invalid:4", TOKEN_WEB_TO_ORDERS: "o".repeat(32), TOKEN_WEB_TO_CATALOG: "c".repeat(32) };
const cookie = fakeSessionCookie("u-buyer-1");
const orderId = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";
const address = { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" };
const order = {
  id: orderId,
  orderNumber: 1001,
  status: "published",
  totalCents: 3600,
  address,
  lines: [{ listingId: "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e", sellerId: "u1Qk3", title: "Stoneware Mug", unitPriceCents: 1800, quantity: 2 }],
  createdAt: "2026-12-20T18:28:20.833Z",
};

function recorder(answer: () => Response) {
  const seen: { url: URL; headers: Headers; method: string; body: unknown }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: new URL(String(input)), headers: new Headers(init?.headers), method: init?.method ?? "GET", body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    return answer();
  }) as unknown as typeof fetch;
  return { fetchImpl, seen };
}

describe("http MarketplaceClient, orders calls (F-WEB-14..F-WEB-16)", () => {
  it("F-WEB-14 placing an order posts to orders with the orders token, the cookie and the client IP, and no price", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json(order, { status: 201 }));
    const input = { lines: [{ listingId: order.lines[0]!.listingId, quantity: 2 }], address, payment: { method: "demo" } } as const;
    const result = await createHttpMarketplaceClient({ fetchImpl, env }).placeOrder(cookie, input, { clientIp: "203.0.113.9" });
    expect(result).toEqual({ kind: "ok", data: order });
    expect(seen[0]?.url.origin).toBe("http://orders.invalid:4");
    expect(`${seen[0]?.method} ${seen[0]?.url.pathname}`).toBe("POST /v1/orders");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${"o".repeat(32)}`);
    expect(seen[0]?.headers.get("x-user-cookie")).toBe(cookie);
    expect(seen[0]?.headers.get("x-client-ip")).toBe("203.0.113.9");
    expect(seen[0]?.body).toEqual(input);
  });

  it("F-WEB-15 the history and the order lookup use their paths and the cookie", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json(order));
    const client = createHttpMarketplaceClient({ fetchImpl, env });
    await client.getOrder(cookie, orderId);
    expect(seen[0]?.url.pathname).toBe(`/v1/orders/${orderId}`);
    const page = recorder(() => Response.json({ items: [order], page: 2, pageSize: 20, total: 21 }));
    const listed = await createHttpMarketplaceClient({ fetchImpl: page.fetchImpl, env }).getOrders(cookie, 2);
    expect(page.seen[0]?.url.pathname + page.seen[0]?.url.search).toBe("/v1/orders?page=2");
    expect(page.seen[0]?.headers.get("x-user-cookie")).toBe(cookie);
    expect(listed.kind === "ok" && orderPageSchema.safeParse(listed.data).success).toBe(true);
  });

  it("F-WEB-16 the seller list uses the seller path", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json({ items: [], page: 1, pageSize: 20, total: 0 }));
    await createHttpMarketplaceClient({ fetchImpl, env }).getSellerOrders(cookie);
    expect(seen[0]?.url.pathname + seen[0]?.url.search).toBe("/v1/seller/orders");
  });

  it("T-WEB-047 an order answer that breaks its schema (an extra field) is unavailable", async () => {
    const { fetchImpl } = recorder(() => Response.json({ ...order, cardNumber: "4111" }));
    expect(await createHttpMarketplaceClient({ fetchImpl, env }).getOrder(cookie, orderId)).toEqual({ kind: "unavailable" });
  });

  it("NF-ZT-08 a missing orders token is unavailable and nothing is sent", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json(order));
    const result = await createHttpMarketplaceClient({ fetchImpl, env: { ...env, TOKEN_WEB_TO_ORDERS: "short" } }).getOrder(cookie, orderId);
    expect(result).toEqual({ kind: "unavailable" });
    expect(seen).toEqual([]);
  });

  it("F-WEB-14 a refusal passes on the code and the safe message only", async () => {
    const { fetchImpl } = recorder(() => Response.json({ error: { code: "E_FORBIDDEN", message: "You are not allowed to do this.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 403 }));
    const result = await createHttpMarketplaceClient({ fetchImpl, env }).getOrders(cookie);
    expect(result).toEqual({ kind: "error", error: { code: "E_FORBIDDEN", message: "You are not allowed to do this." } });
  });
});
