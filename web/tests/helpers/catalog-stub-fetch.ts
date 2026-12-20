import { fakeCategories, fakeListings, fakePictures } from "../../src/shared/lib/fake-catalog-data";

const requestId = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";
const refusal = (status: number, code: string, message: string): Response => Response.json({ error: { code, message, requestId } }, { status });

/** A fetch that answers like catalog does for the public reads, from the same data as the fake client. */
export function catalogStubFetch(seen: { url: URL; init?: RequestInit }[] = []): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    seen.push({ url, init });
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
