import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeListings, fakeSessionCookie } from "../../shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../shared/lib/fake-marketplace-client";
import { DashboardListingsView, EditListingView, SellView } from "./index";

const seller = { state: "signed-in", account: { displayName: "Sana Seller", role: "seller" } } as const;
const buyer = { state: "signed-in", account: { displayName: "Ben Buyer", role: "buyer" } } as const;
const owner = fakeListings[0]!.sellerId;
const cookie = fakeSessionCookie(owner);

function stubFetch(answer: () => Response | Promise<Response>) {
  const spy = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => answer());
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sell page (F-WEB-07)", () => {
  it("T-WEB-017 a seller completes the form and sees the new listing's status in words", async () => {
    const created = { ...fakeListings[0]!, title: "Desk lamp", status: "published" as const };
    const spy = stubFetch(() => Response.json(created, { status: 201 }));
    render(await SellView({ client: new FakeMarketplaceClient(), state: seller, cookie }));
    expect(screen.getByRole("heading", { level: 1, name: "Sell an item" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: "Desk lamp" } });
    fireEvent.change(screen.getByLabelText(/^description/i), { target: { value: "A small lamp." } });
    fireEvent.change(screen.getByLabelText(/^price/i), { target: { value: "18.00" } });
    fireEvent.change(screen.getByLabelText(/^category/i), { target: { value: "home" } });
    fireEvent.click(screen.getByRole("radio", { name: "Lamp" }));
    fireEvent.click(screen.getByRole("button", { name: "Create listing" }));
    expect(await screen.findByText("Status: Published")).toBeTruthy();
    expect(screen.getByRole("link", { name: "View your listings" }).getAttribute("href")).toBe("/dashboard");
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe("/api/listings");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ title: "Desk lamp", description: "A small lamp.", priceCents: 1800, categorySlug: "home", pictureKey: "lamp" });
  });

  it("T-WEB-017 a listing that went under review says so in words", async () => {
    const created = { ...fakeListings[0]!, status: "held" as const, holdReason: "trust_unavailable" };
    stubFetch(() => Response.json(created, { status: 201 }));
    render(await SellView({ client: new FakeMarketplaceClient(), state: seller, cookie }));
    fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: "Desk lamp" } });
    fireEvent.change(screen.getByLabelText(/^description/i), { target: { value: "A small lamp." } });
    fireEvent.change(screen.getByLabelText(/^price/i), { target: { value: "18.00" } });
    fireEvent.change(screen.getByLabelText(/^category/i), { target: { value: "home" } });
    fireEvent.click(screen.getByRole("radio", { name: "Lamp" }));
    fireEvent.click(screen.getByRole("button", { name: "Create listing" }));
    expect(await screen.findByText("Status: Under review")).toBeTruthy();
  });

  it("T-WEB-017 a refusal from the server is shown as its safe message and nothing is created", async () => {
    stubFetch(() => Response.json({ error: { code: "E_FORBIDDEN", message: "You do not have access to this.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 403 }));
    render(await SellView({ client: new FakeMarketplaceClient(), state: seller, cookie }));
    fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: "Desk lamp" } });
    fireEvent.change(screen.getByLabelText(/^description/i), { target: { value: "A small lamp." } });
    fireEvent.change(screen.getByLabelText(/^price/i), { target: { value: "18.00" } });
    fireEvent.change(screen.getByLabelText(/^category/i), { target: { value: "home" } });
    fireEvent.click(screen.getByRole("radio", { name: "Lamp" }));
    fireEvent.click(screen.getByRole("button", { name: "Create listing" }));
    expect((await screen.findByRole("alert")).textContent).toBe("You do not have access to this.");
    expect(screen.queryByText(/^Status:/)).toBeNull();
  });

  it("T-WEB-018 a buyer sees the Become a seller action and no listing form", async () => {
    render(await SellView({ client: new FakeMarketplaceClient(), state: buyer, cookie: undefined }));
    expect(screen.getByRole("button", { name: "Become a seller" })).toBeTruthy();
    expect(screen.queryByLabelText(/^title/i)).toBeNull();
  });

  it("F-WEB-07 a visitor who is signed out is asked to sign in", async () => {
    render(await SellView({ client: new FakeMarketplaceClient(), state: { state: "signed-out" }, cookie: undefined }));
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
  });

  it("T-WEB-009 when catalog is down the sell page shows the error state", async () => {
    render(await SellView({ client: new FakeMarketplaceClient({ unavailable: ["catalog"] }), state: seller, cookie }));
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
    expect(screen.queryByLabelText(/^title/i)).toBeNull();
  });
});

describe("seller dashboard listings (F-WEB-08)", () => {
  const published = fakeListings[0]!;
  const held = { ...fakeListings[2]!, sellerId: published.sellerId, sellerName: published.sellerName, status: "held" as const, holdReason: "toxicity_model" };
  const archived = { ...fakeListings[3]!, sellerId: published.sellerId, sellerName: published.sellerName, archived: true };
  const other = fakeListings[5]!;
  const client = () => new FakeMarketplaceClient({ listings: [published, held, archived, other] });

  it("T-WEB-020 lists every own listing with its status and reason in words, and not other sellers' listings", async () => {
    render(await DashboardListingsView({ client: client(), state: seller, cookie, page: 1 }));
    const table = screen.getByRole("table", { name: "Your listings" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText(published.title)).toBeTruthy();
    expect(within(rows[0]!).getByText("Published")).toBeTruthy();
    expect(within(rows[1]!).getByText("Under review")).toBeTruthy();
    expect(within(rows[1]!).getByText(/the text may be abusive/i)).toBeTruthy();
    expect(within(rows[2]!).getByText("Archived")).toBeTruthy();
    expect(screen.queryByText(other.title)).toBeNull();
  });

  it("T-WEB-020 the dashboard has navigation links and one H1", async () => {
    render(await DashboardListingsView({ client: client(), state: seller, cookie, page: 1 }));
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const nav = screen.getByRole("navigation", { name: "Dashboard" });
    expect(within(nav).getByRole("link", { name: "Listings" }).getAttribute("aria-current")).toBe("page");
  });

  it("F-WEB-08 each active listing offers Edit as a link and Archive as a button, an archived one offers neither", async () => {
    render(await DashboardListingsView({ client: client(), state: seller, cookie, page: 1 }));
    expect(screen.getByRole("link", { name: `Edit ${published.title}` }).getAttribute("href")).toBe(`/sell/${published.id}`);
    expect(screen.getByRole("button", { name: `Archive ${published.title}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Archive ${archived.title}` })).toBeNull();
    expect(screen.queryByRole("link", { name: `Edit ${archived.title}` })).toBeNull();
  });

  it("F-WEB-08 Archive calls the web route and reports the result", async () => {
    const spy = stubFetch(() => Response.json({ ...published, archived: true }));
    render(await DashboardListingsView({ client: client(), state: seller, cookie, page: 1 }));
    fireEvent.click(screen.getByRole("button", { name: `Archive ${published.title}` }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe(`/api/listings/${published.id}/archive`);
    expect(init?.method).toBe("POST");
  });

  it("F-WEB-08 a seller with no listing sees the empty state with a link to the sell page", async () => {
    render(await DashboardListingsView({ client: new FakeMarketplaceClient({ listings: [] }), state: seller, cookie, page: 1 }));
    expect(screen.getByRole("heading", { name: "No listings yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sell an item" }).getAttribute("href")).toBe("/sell");
  });

  it("F-WEB-08 a buyer is pointed to Become a seller and a visitor to Sign in", async () => {
    const { unmount } = render(await DashboardListingsView({ client: client(), state: buyer, cookie: undefined, page: 1 }));
    expect(screen.getByRole("link", { name: "Become a seller" }).getAttribute("href")).toBe("/become-seller");
    unmount();
    render(await DashboardListingsView({ client: client(), state: { state: "signed-out" }, cookie: undefined, page: 1 }));
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
  });

  it("T-WEB-009 when catalog is down the dashboard shows the error state", async () => {
    render(await DashboardListingsView({ client: new FakeMarketplaceClient({ unavailable: ["catalog"] }), state: seller, cookie, page: 1 }));
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
  });
});

describe("edit listing (F-WEB-08)", () => {
  const listing = fakeListings[0]!;

  it("F-WEB-08 the edit form starts with the current values and sends a PATCH to the web route", async () => {
    const spy = stubFetch(() => Response.json({ ...listing, title: "New title", status: "published" }));
    render(await EditListingView({ client: new FakeMarketplaceClient(), state: seller, cookie, id: listing.id }));
    expect((screen.getByLabelText(/^title/i) as HTMLInputElement).value).toBe(listing.title);
    expect((screen.getByLabelText(/^price/i) as HTMLInputElement).value).toBe("18.00");
    expect((screen.getByRole("radio", { name: "Mug" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: "New title" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Status: Published")).toBeTruthy();
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe(`/api/listings/${listing.id}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toMatchObject({ title: "New title", priceCents: 1800, pictureKey: "mug" });
  });

  it("F-WEB-08 a listing the seller does not own gives the not-found response", async () => {
    await expect(EditListingView({ client: new FakeMarketplaceClient(), state: seller, cookie: fakeSessionCookie("someone-else"), id: listing.id })).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });
});
