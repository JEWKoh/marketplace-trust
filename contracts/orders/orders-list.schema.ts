import { z } from "zod";
import { orderPage, pageQueryField } from "./order-fields.js";

/** GET /v1/orders. The session buyer's own orders, newest first, 20 per page. */
export const requestSchema = z.strictObject({ page: pageQueryField.optional() });

export const responseSchema = orderPage;
