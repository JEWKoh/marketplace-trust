import { z } from "zod";
import { pageQueryField, sellerOrderPage } from "./order-fields.js";

/** GET /v1/seller/orders. Seller only. The lines of confirmed orders that belong to the seller's listings, no address. */
export const requestSchema = z.strictObject({ page: pageQueryField.optional() });

export const responseSchema = sellerOrderPage;
