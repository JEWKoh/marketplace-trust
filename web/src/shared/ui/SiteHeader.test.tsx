// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cartStorageKey, useCartStore } from "@/store/cart-store";
import { SiteHeader } from "./SiteHeader";

const id1 = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";

beforeEach(() => {
  useCartStore.setState({ cartLines: [], role: null });
});

describe("header (F-WEB-01, NF-A11Y-06)", () => {
  it("T-A11Y-010 navigation is links and actions are buttons", () => {
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: /marketplace trust/i }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Cart, 0 items" }).getAttribute("href")).toBe("/cart");
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
    expect(screen.getByRole("button", { name: "Menu" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Search" })).toBeTruthy();
    expect(screen.getByRole("search")).toBeTruthy();
    expect(screen.getByLabelText("Search the shop")).toBeTruthy();
  });

  it("T-A11Y-010 a signed-in role shows a Sign out button instead of the Sign in link", () => {
    useCartStore.setState({ role: "seller" });
    render(<SiteHeader />);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(useCartStore.getState().role).toBeNull();
  });

  it("F-WEB-01 the cart link gives the item count in words, computed from the lines", () => {
    useCartStore.setState({ cartLines: [{ listingId: id1, quantity: 1 }] });
    const { unmount } = render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Cart, 1 item" })).toBeTruthy();
    unmount();
    useCartStore.setState({ cartLines: [{ listingId: id1, quantity: 2 }] });
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Cart, 2 items" })).toBeTruthy();
  });

  it("F-WEB-01 the menu button opens and closes the menu, and Escape returns focus to the button", () => {
    render(<SiteHeader />);
    const menu = screen.getByRole("button", { name: "Menu" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(screen.getByRole("link", { name: "Sign in" }), { key: "Escape" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
  });

  it("T-ZT-017 invalid stored cart data is dropped when the header loads", async () => {
    window.localStorage.setItem(cartStorageKey, '{"state":{"cartLines":[{"listingId":"nope","quantity":3}]},"version":1}');
    render(<SiteHeader />);
    await waitFor(() => expect(window.localStorage.getItem(cartStorageKey)).toBeNull());
    expect(screen.getByRole("link", { name: "Cart, 0 items" })).toBeTruthy();
  });

  it("T-ZT-017 a valid stored cart is shown by the header", async () => {
    window.localStorage.setItem(cartStorageKey, JSON.stringify({ state: { cartLines: [{ listingId: id1, quantity: 4 }] }, version: 1 }));
    render(<SiteHeader />);
    expect(await screen.findByRole("link", { name: "Cart, 4 items" })).toBeTruthy();
  });
});

describe("header account (F-WEB-02)", () => {
  it("T-WEB-004 a signed-in account shows its name, a Sign out button and no Sign in link", () => {
    render(<SiteHeader account={{ displayName: "Ada Buyer", role: "buyer" }} />);
    expect(screen.getByText("Signed in as Ada Buyer")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(useCartStore.getState().role).toBe("buyer");
  });

  it("F-WEB-02 a buyer sees a Become a seller link and a seller does not", () => {
    const { unmount } = render(<SiteHeader account={{ displayName: "Ada Buyer", role: "buyer" }} />);
    expect(screen.getByRole("link", { name: "Become a seller" }).getAttribute("href")).toBe("/become-seller");
    unmount();
    render(<SiteHeader account={{ displayName: "Sam Seller", role: "seller" }} />);
    expect(screen.queryByRole("link", { name: "Become a seller" })).toBeNull();
  });

  it("F-WEB-02 a signed-out page clears a stale role in the store", () => {
    useCartStore.setState({ role: "seller" });
    render(<SiteHeader account={null} />);
    expect(useCartStore.getState().role).toBeNull();
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
  });

  it("F-WEB-02 Sign out clears the role at once and posts to the web route", async () => {
    const spy = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({}));
    vi.stubGlobal("fetch", spy);
    try {
      render(<SiteHeader account={{ displayName: "Ada Buyer", role: "buyer" }} />);
      fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
      expect(useCartStore.getState().role).toBeNull();
      await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
      expect(String(spy.mock.calls[0]?.[0])).toBe("/api/sign-out");
      expect(spy.mock.calls[0]?.[1]?.method).toBe("POST");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
