import { z } from "zod";
import { ownListingPage, pageQueryField } from "./listing-fields.js";

/** GET /v1/me/listings. Every status of the session seller's own listings. */
export const requestSchema = z.strictObject({ page: pageQueryField.optional() });

export const responseSchema = ownListingPage;
