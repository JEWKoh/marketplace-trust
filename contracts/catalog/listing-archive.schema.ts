import { z } from "zod";
import { listingDetail } from "./listing-fields.js";

/** POST /v1/listings/{id}/archive has no body. */
export const requestSchema = z.strictObject({});

export const responseSchema = listingDetail;
