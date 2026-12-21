import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeListings, fakeSessionCookie } from "../../shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../shared/lib/fake-marketplace-client";
import { OrderDetailView, OrderHistoryView, SellerOrdersView } from "./index";

const buyer = { state: "signed-in", account: { displayName: "Ben Buyer", role: "buyer" } } as const;
const seller = { state: "signed-in", account: { displayName: "Sana Seller", role: "seller" } } as const;
const mug = fakeListings[0]!;
const buyerCookie = fakeSessionCookie("u-buyer-1");
const sellerCookie = fakeSessionCookie(mug.sellerId);
const address = { name: "Ben Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" };

async function clientWithOrder() {
  const client = new FakeMarketplaceClient();
  const placed = await client.placeOrder(buyerCookie, { lines: [{ listingId: mug.id, quantity: 2 }], address, payment: { method: "demo" } });
  if (placed.kind !== "ok") throw new Error("the fake refused the order");
  return { client, order: placed.data };
}

describe("order history page (F-WEB-15)", () => {
  it("T-WEB-036 a buyer with an order sees it with its number, status in words and total", async () => {
    const { client, order } = await clientWithOrder();
    render(await OrderHistoryView({ client, state: buyer, cookie: buyerCookie, page: 1 }));
    expect(screen.getByRole("heading", { level: 1, name: "Your orders" })).toBeTruthy();
    const link = screen.getByRole("link", { name: `Order ${order.orderNumber}` });
    expect(link.getAttribute("href")).toBe(`/orders/${order.id}`);
    expect(screen.getByText("Confirmed")).toBeTruthy();
    expect(screen.getByText("$36.00")).toBeTruthy();
  });

  it("T-WEB-037 a buyer with no orders sees the empty state", async () => {
    render(await OrderHistoryView({ client: new FakeMarketplaceClient(), state: buyer, cookie: buyerCookie, page: 1 }));
    expect(screen.getByRole("heading", { level: 2, name: "No orders yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Start shopping" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("F-WEB-15 another buyer's orders are not listed", async () => {
    const { client } = await clientWithOrder();
    render(await OrderHistoryView({ client, state: buyer, cookie: fakeSessionCookie("u-buyer-2"), page: 1 }));
    expect(screen.getByRole("heading", { level: 2, name: "No orders yet" })).toBeTruthy();
  });

  it("F-WEB-15 a signed-out visitor is asked to sign in and orders is not called", async () => {
    const client = new FakeMarketplaceClient();
    render(await OrderHistoryView({ client, state: { state: "signed-out" }, cookie: undefined, page: 1 }));
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-15 an orders service that is down shows the unavailable state", async () => {
    render(await OrderHistoryView({ client: new FakeMarketplaceClient({ unavailable: ["orders"] }), state: buyer, cookie: buyerCookie, page: 1 }));
    expect(screen.getByRole("heading", { level: 1, name: "Not available" })).toBeTruthy();
  });
});

describe("held and blocked orders (F-WEB-22)", () => {
  it("T-WEB-051 a held order is shown as Under review in the history and is not shown as Confirmed", async () => {
    const { client, order } = await clientWithOrder();
    client.setOrderStatus(order.id, "held");
    render(await OrderHistoryView({ client, state: buyer, cookie: buyerCookie, page: 1 }));
    const row = screen.getByRole("row", { name: new RegExp(`Order ${order.orderNumber}`) });
    expect(within(row).getByText("Under review")).toBeTruthy();
    expect(screen.queryByText("Confirmed")).toBeNull();
  });

  it("T-WEB-051 a blocked order is shown as Not confirmed in the history and is not shown as Confirmed", async () => {
    const { client, order } = await clientWithOrder();
    client.setOrderStatus(order.id, "blocked");
    render(await OrderHistoryView({ client, state: buyer, cookie: buyerCookie, page: 1 }));
    expect(screen.getByText("Not confirmed")).toBeTruthy();
    expect(screen.queryByText("Confirmed")).toBeNull();
    expect(screen.queryByText("Under review")).toBeNull();
  });

  it("T-WEB-051 the detail page of a held order says that it is not confirmed yet", async () => {
    const { client, order } = await clientWithOrder();
    client.setOrderStatus(order.id, "held");
    render(await OrderDetailView({ client, state: buyer, cookie: buyerCookie, id: order.id }));
    expect(screen.getByText("Status: Under review")).toBeTruthy();
    expect(screen.getByText("This order is under review. It is not confirmed yet.")).toBeTruthy();
  });

  it("T-WEB-051 the detail page of a blocked order says that it was not confirmed", async () => {
    const { client, order } = await clientWithOrder();
    client.setOrderStatus(order.id, "blocked");
    render(await OrderDetailView({ client, state: buyer, cookie: buyerCookie, id: order.id }));
    expect(screen.getByText("Status: Not confirmed")).toBeTruthy();
    expect(screen.getByText("This order was not confirmed.")).toBeTruthy();
  });

  it("T-WEB-051 a confirmed order has no review note", async () => {
    const { client, order } = await clientWithOrder();
    render(await OrderDetailView({ client, state: buyer, cookie: buyerCookie, id: order.id }));
    expect(screen.queryByText(/under review|was not confirmed/i)).toBeNull();
  });
});

describe("order confirmation and detail (F-WEB-14)", () => {
  it("T-WEB-034 the page shows the order number and the status in words, the lines and the total", async () => {
    const { client, order } = await clientWithOrder();
    render(await OrderDetailView({ client, state: buyer, cookie: buyerCookie, id: order.id }));
    expect(screen.getByRole("heading", { level: 1, name: `Order ${order.orderNumber}` })).toBeTruthy();
    expect(screen.getByText("Status: Confirmed")).toBeTruthy();
    expect(screen.getByText("Stoneware Mug")).toBeTruthy();
    expect(screen.getByText("Total: $36.00")).toBeTruthy();
    expect(screen.getByText("Demo payment, no card was used.")).toBeTruthy();
  });

  it("F-WEB-14 an order that is under review says so in words", async () => {
    const { client, order } = await clientWithOrder();
    client.setOrderStatus(order.id, "held");
    render(await OrderDetailView({ client, state: buyer, cookie: buyerCookie, id: order.id }));
    expect(screen.getByText("Status: Under review")).toBeTruthy();
  });
});

describe("seller dashboard orders (F-WEB-16)", () => {
  it("T-WEB-038 a seller sees the line for an own listing with the buyer name and status, and no address", async () => {
    const { client } = await clientWithOrder();
    render(await SellerOrdersView({ client, state: seller, cookie: sellerCookie, page: 1 }));
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
    const row = screen.getByRole("row", { name: /Stoneware Mug/ });
    expect(within(row).getByText("Ben Buyer")).toBeTruthy();
    expect(within(row).getByText("Confirmed")).toBeTruthy();
    expect(within(row).getByText(/2 x/)).toBeTruthy();
    expect(screen.queryByText(/Demo Street|Sampletown/)).toBeNull();
    expect(screen.getByRole("link", { name: "Orders" }).getAttribute("aria-current")).toBe("page");
  });

  it("F-WEB-16 a seller without orders sees the empty state", async () => {
    render(await SellerOrdersView({ client: new FakeMarketplaceClient(), state: seller, cookie: sellerCookie, page: 1 }));
    expect(screen.getByRole("heading", { level: 2, name: "No orders yet" })).toBeTruthy();
  });

  it("F-WEB-16 a buyer account is offered Become a seller and no order is requested", async () => {
    const client = new FakeMarketplaceClient();
    render(await SellerOrdersView({ client, state: buyer, cookie: buyerCookie, page: 1 }));
    expect(screen.getByRole("link", { name: "Become a seller" })).toBeTruthy();
    expect(client.calls).toEqual([]);
  });
});
