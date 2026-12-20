import { z } from "zod";
import { itemStatus, pictureKeyField, priceField, sellerIdField, titleField } from "./listing-fields.js";

/** GET /internal/v1/listings/{id}. For community and orders. Read only. */
export const responseSchema = z.strictObject({
  id: z.uuid(),
  sellerId: sellerIdField,
  title: titleField,
  priceCents: priceField,
  status: itemStatus,
  pictureKey: pictureKeyField,
});
