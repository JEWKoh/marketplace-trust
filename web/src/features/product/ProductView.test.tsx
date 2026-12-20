import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useCartStore } from "../../store/cart-store";
import { fakeListings, fakeSessionCookie } from "../../shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../shared/lib/fake-marketplace-client";
import { ProductView } from "./index";

const listing = fakeListings[0]!;
const held = { ...fakeListings[1]!, status: "held" as const, holdReason: "trust_unavailable" };

describe("product page (F-WEB-05)", () => {
  it("T-WEB-013 shows picture with alt text, price, title, seller link, description and review placeholder", async () => {
    render(await ProductView({ client: new FakeMarketplaceClient(), id: listing.id }));
    expect(screen.getByRole("heading", { level: 1, name: listing.title })).toBeTruthy();
    expect(screen.getByRole("img", { name: /mug/i }).getAttribute("src")).toBe("/pictures/mug.svg");
    expect(screen.getByText("$18.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: listing.sellerName }).getAttribute("href")).toBe(`/s/${listing.sellerId}`);
    expect(screen.getByText(listing.description)).toBeTruthy();
    expect(screen.getByText("No reviews yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeTruthy();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: listing.categoryName }).getAttribute("href")).toBe(`/c/${listing.categorySlug}`);
  });

  it("T-WEB-013 Add to cart puts the listing in the cart store and says so", async () => {
    useCartStore.setState({ cartLines: [] });
    render(await ProductView({ client: new FakeMarketplaceClient(), id: listing.id }));
    fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
    expect(useCartStore.getState().cartLines).toEqual([{ listingId: listing.id, quantity: 1 }]);
  });

  it("T-WEB-014 a held listing gives the not-found response to a visitor", async () => {
    const client = new FakeMarketplaceClient({ listings: [held] });
    await expect(ProductView({ client, id: held.id })).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });

  it("T-WEB-014 a held listing gives the not-found response to another user", async () => {
    const client = new FakeMarketplaceClient({ listings: [held] });
    await expect(ProductView({ client, id: held.id, cookie: fakeSessionCookie("someone-else") })).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });

  it("T-WEB-014 the owner sees a held listing with the status in words, a reason, and no Add to cart", async () => {
    const client = new FakeMarketplaceClient({ listings: [held] });
    render(await ProductView({ client, id: held.id, cookie: fakeSessionCookie(held.sellerId) }));
    expect(screen.getByText("Under review")).toBeTruthy();
    expect(screen.getByText(/a person will look at it/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add to cart" })).toBeNull();
  });

  it("T-WEB-015 a description with an HTML tag is shown as text", async () => {
    const tricky = { ...listing, description: "<b>bold</b> <script>alert(1)</script> [link](http://x.test)" };
    const { container } = render(await ProductView({ client: new FakeMarketplaceClient({ listings: [tricky] }), id: tricky.id }));
    expect(screen.getByText(tricky.description)).toBeTruthy();
    expect(container.innerHTML).not.toContain("<script");
    expect(container.innerHTML).not.toContain("<b>");
    expect(screen.queryByText("bold")).toBeNull();
    expect(screen.queryByRole("link", { name: "link" })).toBeNull();
  });

  it("T-WEB-009 when catalog is down the product page shows the error state with a retry link", async () => {
    render(await ProductView({ client: new FakeMarketplaceClient({ unavailable: ["catalog"] }), id: listing.id }));
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Retry" }).getAttribute("href")).toBe(`/p/${listing.id}`);
  });
});
