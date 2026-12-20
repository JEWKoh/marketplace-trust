// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { cartStorageKey, selectCartCount, useCartStore } from "./cart-store";

const id1 = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";
const id2 = "0b9f8a5e-2f6b-4c1e-9a58-0d4f3c7a1e22";

beforeEach(() => {
  useCartStore.setState({ cartLines: [], role: null });
});

describe("shared UI state (F-WEB-09)", () => {
  it("T-WEB-021 the store holds only the cart lines and the signed-in role", () => {
    const state = useCartStore.getState();
    const dataKeys = Object.entries(state)
      .filter(([, value]) => typeof value !== "function")
      .map(([key]) => key)
      .sort();
    expect(dataKeys).toEqual(["cartLines", "role"]);
  });

  it("T-WEB-021 the cart count is computed from the lines and is not stored", () => {
    useCartStore.getState().addLine(id1, 2);
    useCartStore.getState().addLine(id2, 1);
    useCartStore.getState().addLine(id1, 3);
    expect(useCartStore.getState().cartLines).toEqual([
      { listingId: id1, quantity: 5 },
      { listingId: id2, quantity: 1 },
    ]);
    expect(selectCartCount(useCartStore.getState())).toBe(6);
    expect(Object.keys(useCartStore.getState())).not.toContain("count");
  });

  it("T-WEB-021 a quantity stays between 1 and 10 and a line can be removed", () => {
    useCartStore.getState().addLine(id1, 8);
    useCartStore.getState().addLine(id1, 8);
    expect(useCartStore.getState().cartLines[0]?.quantity).toBe(10);
    useCartStore.getState().removeLine(id1);
    expect(useCartStore.getState().cartLines).toEqual([]);
  });

  it("T-WEB-021 only the cart lines are written to storage", () => {
    useCartStore.getState().addLine(id1, 1);
    useCartStore.getState().setRole("seller");
    const stored = JSON.parse(window.localStorage.getItem(cartStorageKey) ?? "null") as { state: Record<string, unknown> };
    expect(Object.keys(stored.state)).toEqual(["cartLines"]);
  });
});

describe("stored data is untrusted (NF-ZT-08)", () => {
  it("T-ZT-017 invalid stored data is discarded and removed", async () => {
    for (const bad of ["not json", '{"state":{"cartLines":[{"listingId":"x","quantity":99}]},"version":1}', '{"state":{"cartLines":"no"},"version":1}', "null", "[]"]) {
      window.localStorage.setItem(cartStorageKey, bad);
      await useCartStore.persist.rehydrate();
      expect(useCartStore.getState().cartLines, bad).toEqual([]);
      expect(window.localStorage.getItem(cartStorageKey), bad).toBeNull();
    }
  });

  it("T-ZT-017 valid stored data is loaded", async () => {
    window.localStorage.setItem(cartStorageKey, JSON.stringify({ state: { cartLines: [{ listingId: id1, quantity: 2 }] }, version: 1 }));
    await useCartStore.persist.rehydrate();
    expect(useCartStore.getState().cartLines).toEqual([{ listingId: id1, quantity: 2 }]);
  });
});
