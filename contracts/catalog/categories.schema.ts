import { z } from "zod";
import { categorySlugField } from "./listing-fields.js";

/** GET /v1/categories. The 4 seeded categories in display order. */
export const responseSchema = z.strictObject({
  categories: z.array(z.strictObject({ slug: categorySlugField, name: z.string().min(1).max(60) })),
});
