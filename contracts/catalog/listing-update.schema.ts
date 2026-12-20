import { z } from "zod";
import { categorySlugField, descriptionField, listingDetail, pictureKeyField, priceField, titleField } from "./listing-fields.js";

/** PATCH /v1/listings/{id}. At least one field. The listing goes back to pending and is scored again. */
export const requestSchema = z
  .strictObject({
    title: titleField.optional(),
    description: descriptionField.optional(),
    priceCents: priceField.optional(),
    categorySlug: categorySlugField.optional(),
    pictureKey: pictureKeyField.optional(),
  })
  .refine((body) => Object.keys(body).length > 0);

export const responseSchema = listingDetail;
