import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeListings } from "../../shared/lib/fake-catalog-data";
import { useCartStore } from "../../store/cart-store";
import { CheckoutForm, CheckoutView } from "./index";

const mug = fakeListings[0]!;

function fillAddress(overrides: Partial<Record<"name" | "line1" | "city" | "postcode" | "country", string>> = {}): void {
  const values = { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land", ...overrides };
  fireEvent.change(screen.getByLabelText(/^Full name/), { target: { value: values.name } });
  fireEvent.change(screen.getByLabelText(/^Address line/), { target: { value: values.line1 } });
  fireEvent.change(screen.getByLabelText(/^City/), { target: { value: values.city } });
  fireEvent.change(screen.getByLabelText(/^Postcode/), { target: { value: values.postcode } });
  fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: values.country } });
}

const placed = {
  id: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e",
  orderNumber: 1001,
  status: "published",
  totalCents: 3600,
  address: { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" },
  lines: [{ listingId: mug.id, sellerId: mug.sellerId, title: mug.title, unitPriceCents: 1800, quantity: 2 }],
  createdAt: "2026-12-20T18:28:20.833Z",
};

beforeEach(() => {
  useCartStore.setState({ cartLines: [{ listingId: mug.id, quantity: 2 }], role: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("checkout payment step (F-WEB-14)", () => {
  it("T-WEB-035 the payment step says Demo payment, no card needed and no input accepts card data", () => {
    render(<CheckoutForm />);
    expect(screen.getByText("Demo payment, no card needed")).toBeTruthy();
    const boxes = screen.getAllByRole("textbox");
    expect(boxes.map((box) => box.getAttribute("name")).sort()).toEqual(["city", "country", "line1", "name", "postcode"]);
    for (const role of ["combobox", "spinbutton", "checkbox", "radio", "searchbox"] as const) expect(screen.queryAllByRole(role), role).toEqual([]);
    for (const box of boxes) {
      expect(box.getAttribute("autocomplete") ?? "", box.id).not.toMatch(/^cc-/);
      expect(`${box.getAttribute("name")} ${box.id} ${box.getAttribute("placeholder") ?? ""}`).not.toMatch(/card|cvv|cvc|expiry|iban|account/i);
    }
    expect(screen.queryByLabelText(/card|cvv|cvc|expiry|iban/i)).toBeNull();
  });

  it("F-WEB-14 a completed form posts the lines, the address and the demo method, with no price, then empties the cart and goes to the order", async () => {
    const spy = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json(placed, { status: 201 }));
    vi.stubGlobal("fetch", spy);
    const onPlaced = vi.fn();
    render(<CheckoutForm onPlaced={onPlaced} />);
    fillAddress();
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    await waitFor(() => expect(onPlaced).toHaveBeenCalledWith(placed.id));
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe("/api/orders");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      lines: [{ listingId: mug.id, quantity: 2 }],
      address: { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" },
      payment: { method: "demo" },
    });
    expect(useCartStore.getState().cartLines).toEqual([]);
  });

  it("F-WEB-14 a missing field or a run of 13 or more digits is refused in the form and nothing is sent", async () => {
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    render(<CheckoutForm onPlaced={vi.fn()} />);
    fillAddress({ city: "" });
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(await screen.findByText("Error: Enter your city.")).toBeTruthy();
    fillAddress({ line1: "4111111111111111" });
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(await screen.findByText("Error: Do not enter numbers with 13 or more digits in a row. This shop takes no card data.")).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
  });

  it("F-WEB-14 a refusal from the server is shown as its safe message and the cart is kept", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: { code: "E_FORBIDDEN", message: "You are not allowed to do this.", requestId: "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11" } }, { status: 403 })),
    );
    render(<CheckoutForm onPlaced={vi.fn()} />);
    fillAddress();
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect((await screen.findByRole("alert")).textContent).toBe("You are not allowed to do this.");
    expect(useCartStore.getState().cartLines).toHaveLength(1);
  });

  it("F-WEB-14 an empty cart offers the shop instead of the form", async () => {
    useCartStore.setState({ cartLines: [] });
    render(<CheckoutForm />);
    expect(await screen.findByText("Your cart is empty.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Place order" })).toBeNull();
  });
});

describe("checkout page gate (F-WEB-14)", () => {
  it("F-WEB-14 a signed-out visitor is asked to sign in and sees no form", () => {
    render(CheckoutView({ state: { state: "signed-out" } }));
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
    expect(screen.queryByRole("button", { name: "Place order" })).toBeNull();
  });

  it("F-WEB-14 a signed-in buyer sees the form", () => {
    render(CheckoutView({ state: { state: "signed-in", account: { displayName: "Ben Buyer", role: "buyer" } } }));
    expect(screen.getByRole("heading", { level: 1, name: "Checkout" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Place order" })).toBeTruthy();
  });
});
