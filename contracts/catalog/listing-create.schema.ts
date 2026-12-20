import { z } from "zod";
import { categorySlugField, descriptionField, listingDetail, pictureKeyField, priceField, titleField } from "./listing-fields.js";

/** POST /v1/listings. The seller is the session user, so a sellerId field is refused as unknown. */
export const requestSchema = z.strictObject({
  title: titleField,
  description: descriptionField,
  priceCents: priceField,
  categorySlug: categorySlugField,
  pictureKey: pictureKeyField,
});

export const responseSchema = listingDetail;
