import { fakeCategories, fakeListings, fakePictures } from "../../src/shared/lib/fake-catalog-data";

const requestId = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";
const refusal = (status: number, code: string, message: string): Response => Response.json({ error: { code, message, requestId } }, { status });

type StubOrder = { id: string; orderNumber: number; status: "published"; totalCents: number; address: unknown; lines: unknown[]; createdAt: string };

/** A fetch that answers like catalog does for the public reads and like orders does for orders, from the same data as the fake client. */
export function catalogStubFetch(seen: { url: URL; init?: RequestInit }[] = []): typeof fetch {
  const orders: StubOrder[] = [];
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    seen.push({ url, init });
    if (url.pathname === "/v1/orders" && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { lines: { listingId: string; quantity: number }[]; address: unknown };
      const lines = body.lines.map((line) => {
        const listing = fakeListings.find((candidate) => candidate.id === line.listingId)!;
        return { listingId: listing.id, sellerId: listing.sellerId, title: listing.title, unitPriceCents: listing.priceCents, quantity: line.quantity };
      });
      const order: StubOrder = {
        id: crypto.randomUUID(),
        orderNumber: 1001 + orders.length,
        status: "published",
        totalCents: lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0),
        address: body.address,
        lines,
        createdAt: new Date().toISOString(),
      };
      orders.unshift(order);
      return Response.json(order, { status: 201 });
    }
    if (url.pathname === "/v1/orders") return Response.json({ items: orders.slice(0, 20), page: 1, pageSize: 20, total: orders.length });
    if (url.pathname === "/v1/seller/orders") return Response.json({ items: [], page: 1, pageSize: 20, total: 0 });
    const oneOrder = /^\/v1\/orders\/([^/]+)$/.exec(url.pathname);
    if (oneOrder !== null) {
      const found = orders.find((order) => order.id === oneOrder[1]);
      return found ? Response.json(found) : refusal(404, "E_NOT_FOUND", "Not found.");
    }
    if (url.pathname === "/health") return Response.json({ status: "ok" });
    if (url.pathname === "/v1/categories") return Response.json({ categories: fakeCategories });
    if (url.pathname === "/v1/pictures") return Response.json({ pictures: fakePictures });
    if (url.pathname === "/v1/listings" && url.searchParams.get("feed") === "home") {
      const items = fakeListings.slice(0, 8).map(({ id, title, priceCents, pictureKey, categorySlug, sellerId, sellerName, createdAt }) => ({ id, title, priceCents, pictureKey, categorySlug, sellerId, sellerName, createdAt }));
      return Response.json({ items, page: 1, pageSize: 12, total: 8 });
    }
    const one = /^\/v1\/listings\/([^/]+)$/.exec(url.pathname);
    if (one !== null) {
      const found = fakeListings.find((listing) => listing.id === one[1]);
      return found ? Response.json(found) : refusal(404, "E_NOT_FOUND", "We could not find that.");
    }
    return refusal(404, "E_NOT_FOUND", "We could not find that.");
  }) as unknown as typeof fetch;
}
