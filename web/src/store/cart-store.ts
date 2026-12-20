import { z } from "zod";
import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import { cartLimits } from "../shared/lib/limits";

/** Shared UI state that outlives a page: the cart lines and the signed-in role. Nothing else (F-WEB-09). */
export type Role = "buyer" | "seller" | "moderator";

/** A stored line keeps only the id and the quantity. Any other field, such as a price, is dropped (F-WEB-13, NF-ST-03). */
const cartLineSchema = z.object({
  listingId: z.uuid(),
  quantity: z.number().int().min(1).max(cartLimits.quantity),
});
export type CartLine = z.infer<typeof cartLineSchema>;

type PersistedCart = { cartLines: CartLine[] };

const storedSchema = z.strictObject({
  state: z.strictObject({ cartLines: z.array(cartLineSchema).max(cartLimits.lines) }),
  version: z.literal(1),
});

export const cartStorageKey = "marketplace-trust-cart";

/** Local storage is untrusted. Data that fails the schema is discarded and removed (NF-ZT-08). */
const validatedStorage: PersistStorage<PersistedCart> = {
  getItem(name) {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(name);
    if (raw === null) return null;
    try {
      const parsed = storedSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    } catch {
      // Not JSON: fall through and discard.
    }
    window.localStorage.removeItem(name);
    return null;
  },
  setItem(name, value) {
    if (typeof window !== "undefined") window.localStorage.setItem(name, JSON.stringify(value));
  },
  removeItem(name) {
    if (typeof window !== "undefined") window.localStorage.removeItem(name);
  },
};

type CartState = {
  cartLines: CartLine[];
  role: Role | null;
  addLine: (listingId: string, quantity: number) => void;
  removeLine: (listingId: string) => void;
  setRole: (role: Role | null) => void;
};

const clampQuantity = (quantity: number): number => Math.min(cartLimits.quantity, Math.max(1, Math.trunc(quantity)));

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      cartLines: [],
      role: null,
      addLine: (listingId, quantity) =>
        set((state) => {
          const existing = state.cartLines.find((line) => line.listingId === listingId);
          if (existing) {
            return {
              cartLines: state.cartLines.map((line) => (line === existing ? { listingId, quantity: clampQuantity(line.quantity + quantity) } : line)),
            };
          }
          if (state.cartLines.length >= cartLimits.lines) return state;
          return { cartLines: [...state.cartLines, { listingId, quantity: clampQuantity(quantity) }] };
        }),
      removeLine: (listingId) => set((state) => ({ cartLines: state.cartLines.filter((line) => line.listingId !== listingId) })),
      setRole: (role) => set({ role }),
    }),
    {
      name: cartStorageKey,
      version: 1,
      storage: validatedStorage,
      partialize: (state) => ({ cartLines: state.cartLines }),
      // Hydration runs in an effect in the header, so the server and the first client render agree.
      skipHydration: true,
    },
  ),
);

/** The count is computed from the lines and never stored. */
export const selectCartCount = (state: Pick<CartState, "cartLines">): number => state.cartLines.reduce((total, line) => total + line.quantity, 0);
