import { listingDetail } from "./listing-fields.js";

/** GET /v1/listings/{id}. Visible to anyone when published, otherwise to the owner only. */
export const responseSchema = listingDetail;
