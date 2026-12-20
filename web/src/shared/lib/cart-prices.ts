import { z } from "zod";
import { titleField } from "../../../../contracts/orders/order-fields";
import { cartLimits } from "./limits";

/**
 * What the cart page learns about the listings in the cart: the catalog title and price, and nothing else. The
 * browser stores only listing ids and quantities, so every price shown comes from this answer (F-WEB-13).
 */
export const cartPricesSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        id: z.uuid(),
        title: titleField,
        priceCents: z.number().int().min(100).max(1000000),
        pictureKey: z.string().min(1).max(32),
      }),
    )
    .max(cartLimits.lines),
});
export type CartPrices = z.infer<typeof cartPricesSchema>;
