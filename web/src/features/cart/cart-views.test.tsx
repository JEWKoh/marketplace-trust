import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeListings } from "../../shared/lib/fake-catalog-data";
import { SiteHeader } from "../../shared/ui/SiteHeader";
import { cartStorageKey, useCartStore } from "../../store/cart-store";
import { CartView } from "./index";

const mug = fakeListings[0]!;
const lamp = fakeListings[3]!;

function priceAnswer(ids: string[]): Response {
  const items = fakeListings.filter((listing) => ids.includes(listing.id)).map(({ id, title, priceCents, pictureKey }) => ({ id, title, priceCents, pictureKey }));
  return Response.json({ items });
}

function stubFetch() {
  const spy = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => priceAnswer(new URL(String(input), "http://web.invalid").searchParams.get("ids")?.split(",") ?? []));
  vi.stubGlobal("fetch", spy);
  return spy;
}

function withQueries(children: ReactNode): ReactNode {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  useCartStore.setState({ cartLines: [], role: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("cart page (F-WEB-13)", () => {
  it("T-WEB-032 invalid JSON in storage is discarded: the cart is empty, no error page is shown and no price is asked for", async () => {
    window.localStorage.setItem(cartStorageKey, "{not json");
    const spy = stubFetch();
    render(withQueries(<CartView />));
    expect(await screen.findByRole("heading", { level: 1, name: "Your cart" })).toBeTruthy();
    expect(await screen.findByText("Your cart is empty.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Not available")).toBeNull();
    expect(spy).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(cartStorageKey)).toBeNull();
  });

  it("T-WEB-033 a stored price field is ignored and the catalog price is shown", async () => {
    window.localStorage.setItem(cartStorageKey, JSON.stringify({ state: { cartLines: [{ listingId: mug.id, quantity: 2, priceCents: 1, price: 0.01 }] }, version: 1 }));
    const spy = stubFetch();
    render(withQueries(<CartView />));
    expect(await screen.findByText("Stoneware Mug")).toBeTruthy();
    expect(screen.getAllByText("$18.00").length).toBeGreaterThan(0);
    expect(screen.queryByText("$0.01")).toBeNull();
    const url = String(spy.mock.calls[0]?.[0]);
    expect(url).toBe(`/api/cart-prices?ids=${mug.id}`);
    expect(new URL(url, "http://web.invalid").search).not.toMatch(/price/i);
  });

  it("F-WEB-13 the line total and the cart total are computed from the catalog price and the quantity", async () => {
    useCartStore.setState({ cartLines: [{ listingId: mug.id, quantity: 2 }, { listingId: lamp.id, quantity: 1 }] });
    stubFetch();
    render(withQueries(<CartView />));
    await screen.findByText("Table Lamp");
    expect(screen.getByText("$36.00")).toBeTruthy();
    expect(screen.getByText("Total: $81.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Checkout" }).getAttribute("href")).toBe("/checkout");
  });

  it("F-WEB-13 a line can be removed", async () => {
    useCartStore.setState({ cartLines: [{ listingId: mug.id, quantity: 1 }] });
    stubFetch();
    render(withQueries(<CartView />));
    fireEvent.click(await screen.findByRole("button", { name: "Remove Stoneware Mug" }));
    await waitFor(() => expect(useCartStore.getState().cartLines).toEqual([]));
    expect(await screen.findByText("Your cart is empty.")).toBeTruthy();
  });

  it("F-WEB-13 a catalog that cannot be reached shows the unavailable state with no upstream text", async () => {
    useCartStore.setState({ cartLines: [{ listingId: mug.id, quantity: 1 }] });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code: "E_UPSTREAM", message: "A required service is not available.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 503 })));
    render(withQueries(<CartView />));
    expect(await screen.findByText("The prices are not available right now. Try again later.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Checkout" })).toBeNull();
  });
});

describe("compute, do not store (NF-ST-03)", () => {
  it("T-ST-003 a cart with two lines has no count field and the header shows 2", async () => {
    window.localStorage.setItem(
      cartStorageKey,
      JSON.stringify({ state: { cartLines: [{ listingId: mug.id, quantity: 1 }, { listingId: lamp.id, quantity: 1 }] }, version: 1 }),
    );
    render(<SiteHeader account={null} />);
    expect(await screen.findByRole("link", { name: "Cart, 2 items" })).toBeTruthy();
    const keys = Object.keys(useCartStore.getState());
    expect(keys.filter((key) => /count|total/i.test(key))).toEqual([]);
    const stored = JSON.parse(window.localStorage.getItem(cartStorageKey) ?? "null") as { state: Record<string, unknown> };
    expect(Object.keys(stored.state)).toEqual(["cartLines"]);
  });
});
