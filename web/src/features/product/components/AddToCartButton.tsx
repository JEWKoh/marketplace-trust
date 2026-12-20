"use client";

import { useAnnounce } from "../../../shared/ui/StatusRegion";
import { useCartStore } from "../../../store/cart-store";

/** Adds one of the listing to the cart. The cart lives in the persisted store (F-WEB-09). */
export function AddToCartButton({ listingId, title }: { listingId: string; title: string }) {
  const addLine = useCartStore((state) => state.addLine);
  const announce = useAnnounce();
  return (
    <button
      type="button"
      className="button button-primary"
      onClick={() => {
        addLine(listingId, 1);
        announce(`${title} was added to your cart.`);
      }}
    >
      Add to cart
    </button>
  );
}
