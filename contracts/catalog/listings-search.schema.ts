import { z } from "zod";
import { categorySlugField, listingPage, pageQueryField, priceQueryField, sortField } from "./listing-fields.js";

/** GET /v1/listings. The home feed is feed=home alone. A search uses any of the other fields. */
export const requestSchema = z.union([
  z.strictObject({ feed: z.literal("home") }),
  z.strictObject({
    q: z.string().max(80).optional(),
    category: categorySlugField.optional(),
    minPrice: priceQueryField.optional(),
    maxPrice: priceQueryField.optional(),
    sort: sortField.optional(),
    page: pageQueryField.optional(),
  }),
]);

export const responseSchema = listingPage;
