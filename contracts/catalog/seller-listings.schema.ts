import { z } from "zod";
import { listingPage, pageQueryField } from "./listing-fields.js";

/** GET /v1/sellers/{sellerId}/listings. Published, not archived. */
export const requestSchema = z.strictObject({ page: pageQueryField.optional() });

export const responseSchema = listingPage;
