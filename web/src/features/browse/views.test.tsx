import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeListings } from "../../shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../shared/lib/fake-marketplace-client";
import { CategoryView, HomeView, SearchView, SellerProfileView } from "./index";

const seller = fakeListings[0]!.sellerId;

describe("home and category pages (F-WEB-03)", () => {
  it("T-WEB-007 the home page shows 8 cards and 4 category links", async () => {
    render(await HomeView({ client: new FakeMarketplaceClient() }));
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("article")).toHaveLength(8);
    const categories = screen.getByRole("navigation", { name: "Categories" });
    const links = within(categories).getAllByRole("link");
    expect(links).toHaveLength(4);
    expect(links[0]?.getAttribute("href")).toBe("/c/home");
    expect(screen.getByText("Listings are checked by small models and by people.")).toBeTruthy();
  });

  it("T-WEB-007 a card shows picture with alt text, title link, price and seller", async () => {
    render(await HomeView({ client: new FakeMarketplaceClient() }));
    const first = fakeListings[0]!;
    const card = screen.getAllByRole("article")[0]!;
    expect(within(card).getByRole("link", { name: first.title }).getAttribute("href")).toBe(`/p/${first.id}`);
    expect(within(card).getByRole("img").getAttribute("src")).toBe(`/pictures/${first.pictureKey}.svg`);
    expect(within(card).getByText("$18.00")).toBeTruthy();
    expect(within(card).getByText(first.sellerName)).toBeTruthy();
  });

  it("T-WEB-008 a category page shows only that category with breadcrumbs", async () => {
    render(await CategoryView({ client: new FakeMarketplaceClient(), slug: "outdoors" }));
    expect(screen.getByRole("heading", { level: 1, name: "Outdoors" })).toBeTruthy();
    const expected = fakeListings.filter((listing) => listing.categorySlug === "outdoors");
    expect(screen.getAllByRole("article")).toHaveLength(expected.length);
    for (const listing of expected) expect(screen.getByRole("link", { name: listing.title })).toBeTruthy();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
    expect(within(crumbs).getByText("Outdoors").getAttribute("aria-current")).toBe("page");
  });

  it("T-WEB-008 an unknown category gives the not-found response", async () => {
    await expect(CategoryView({ client: new FakeMarketplaceClient(), slug: "nope" })).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });

  it("T-WEB-009 when catalog is down the home page shows the error state with a retry link and nothing else", async () => {
    render(await HomeView({ client: new FakeMarketplaceClient({ unavailable: ["catalog"] }) }));
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Retry" }).getAttribute("href")).toBe("/");
    expect(screen.queryAllByRole("article")).toHaveLength(0);
  });

  it("T-WEB-009 a category page offers a retry link to the same category", async () => {
    render(await CategoryView({ client: new FakeMarketplaceClient({ unavailable: ["catalog"] }), slug: "home" }));
    expect(screen.getByRole("link", { name: "Retry" }).getAttribute("href")).toBe("/c/home");
  });
});

describe("search results (F-WEB-04)", () => {
  it("T-WEB-010 category and price filters apply, the count follows, and the form keeps the values", async () => {
    render(await SearchView({ client: new FakeMarketplaceClient(), params: { category: "stationery", minPrice: "13", maxPrice: "30" } }));
    const expected = fakeListings.filter((l) => l.categorySlug === "stationery" && l.priceCents >= 1300 && l.priceCents <= 3000);
    expect(expected.length).toBeGreaterThan(0);
    expect(screen.getAllByRole("article")).toHaveLength(expected.length);
    expect(screen.getByRole("heading", { level: 2, name: `${expected.length} ${expected.length === 1 ? "result" : "results"}` })).toBeTruthy();
    expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("stationery");
    expect((screen.getByLabelText(/^Minimum price/) as HTMLInputElement).value).toBe("13");
    expect((screen.getByLabelText(/^Maximum price/) as HTMLInputElement).value).toBe("30");
  });

  it("T-WEB-010 text and sort apply, cheapest first", async () => {
    render(await SearchView({ client: new FakeMarketplaceClient(), params: { q: "A", sort: "price_asc" } }));
    const prices = screen.getAllByText(/^\$\d+\.\d\d$/).map((node) => Number(node.textContent!.slice(1)));
    expect(prices.length).toBeGreaterThan(1);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it("T-WEB-010 every page has 12 results at most and a Next link when there are more", async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...fakeListings[i % 12]!, id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` }));
    render(await SearchView({ client: new FakeMarketplaceClient({ listings: many }), params: { page: "1" } }));
    expect(screen.getAllByRole("article")).toHaveLength(12);
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(pagination).getByRole("link", { name: "Next" }).getAttribute("href")).toContain("page=2");
    expect(within(pagination).queryByRole("link", { name: "Previous" })).toBeNull();
  });

  it("T-WEB-011 no match shows the empty state with a suggestion and a way out", async () => {
    render(await SearchView({ client: new FakeMarketplaceClient(), params: { q: "zzzzzz" } }));
    expect(screen.getByRole("heading", { name: "No listings found" })).toBeTruthy();
    expect(screen.getByText("Try a different word or remove a filter.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Clear filters" }).getAttribute("href")).toBe("/search");
    expect(screen.queryAllByRole("article")).toHaveLength(0);
  });

  it("T-WEB-011 a filter value that is not valid is ignored and said so", async () => {
    render(await SearchView({ client: new FakeMarketplaceClient(), params: { minPrice: "abc", sort: "random" } }));
    expect(screen.getByText("Some filters were not valid and were ignored.")).toBeTruthy();
    expect(screen.getAllByRole("article").length).toBeGreaterThan(0);
  });

  it("T-WEB-009 when catalog is down the search page shows the error state", async () => {
    render(await SearchView({ client: new FakeMarketplaceClient({ unavailable: ["catalog"] }), params: {} }));
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
  });

  it("T-WEB-012 the filters are a labelled form with an Apply button and the results heading can take focus", async () => {
    render(await SearchView({ client: new FakeMarketplaceClient(), params: { category: "home" } }));
    const form = screen.getByRole("search", { name: "Filters" });
    expect(form.getAttribute("method")?.toLowerCase()).toBe("get");
    expect(form.getAttribute("action")).toBe("/search");
    for (const label of [/^Search text/, "Category", /^Minimum price/, /^Maximum price/, "Sort by"]) expect(within(form).getByLabelText(label)).toBeTruthy();
    expect(within(form).getByRole("button", { name: "Apply" })).toBeTruthy();
    const heading = screen.getByRole("heading", { level: 2, name: /results?$/ });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(heading);
  });

  it("T-WEB-012 without a filter the page does not steal focus", async () => {
    render(await SearchView({ client: new FakeMarketplaceClient(), params: {} }));
    expect(document.activeElement).toBe(document.body);
  });
});

describe("seller profile (F-WEB-06)", () => {
  it("T-WEB-016 shows the seller name and that seller's listings only", async () => {
    render(await SellerProfileView({ client: new FakeMarketplaceClient(), sellerId: seller, page: 1 }));
    const expected = fakeListings.filter((l) => l.sellerId === seller);
    expect(screen.getByRole("heading", { level: 1, name: expected[0]!.sellerName })).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(expected.length);
  });

  it("T-WEB-016 a seller with no published listing gives the not-found response", async () => {
    await expect(SellerProfileView({ client: new FakeMarketplaceClient(), sellerId: "nobody", page: 1 })).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });
});
