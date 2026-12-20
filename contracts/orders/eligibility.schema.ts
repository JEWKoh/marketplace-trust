import { z } from "zod";
import { sellerIdField } from "./order-fields.js";

/** GET /internal/v1/eligibility?buyerId=&listingId=. Community only. The answer is a boolean and nothing else. */
export const requestSchema = z.strictObject({ buyerId: sellerIdField, listingId: z.uuid() });

export const responseSchema = z.strictObject({ eligible: z.boolean() });
