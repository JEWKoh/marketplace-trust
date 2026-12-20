import { z } from "zod";

/** The 12 built-in picture keys (SPEC.md section 4). The catalog serves them with alt text at GET /v1/pictures. */
export const pictureKeys = ["mug", "teapot", "lamp", "backpack", "chair", "bottle", "notebook", "pen", "clock", "scarf", "hat", "gloves"] as const;

export const itemStatus = z.enum(["pending", "published", "held", "blocked"]);

/** Field caps and the price range come from SPEC.md section 4. */
export const titleField = z.string().min(1).max(80);
export const descriptionField = z.string().min(1).max(2000);
export const priceField = z.number().int().min(100).max(1000000);
export const categorySlugField = z.string().regex(/^[a-z0-9-]{1,40}$/);
export const pictureKeyField = z.enum(pictureKeys);
export const sellerIdField = z.string().min(1).max(64);
export const sellerNameField = z.string().min(1).max(60);

/** The sort names are this contract's choice (SPEC.md names three orders and no spelling). */
export const sortField = z.enum(["newest", "price_asc", "price_desc"]);

/** A query value as it arrives on the wire: digits only, then range checked. */
export const priceQueryField = z
  .string()
  .regex(/^\d{1,7}$/)
  .refine((value) => Number(value) >= 100 && Number(value) <= 1000000);
export const pageQueryField = z
  .string()
  .regex(/^\d{1,4}$/)
  .refine((value) => Number(value) >= 1);

/** What a card in a list needs. */
export const listingCard = z.strictObject({
  id: z.uuid(),
  title: titleField,
  priceCents: priceField,
  pictureKey: pictureKeyField,
  categorySlug: categorySlugField,
  sellerId: sellerIdField,
  sellerName: sellerNameField,
  createdAt: z.iso.datetime(),
});

/** The full listing. status and holdReason are shown to the owner. Anyone else only sees published ones. */
export const listingDetail = listingCard.extend({
  description: descriptionField,
  categoryName: z.string().min(1).max(60),
  status: itemStatus,
  holdReason: z.string().min(1).max(60).nullable(),
  archived: z.boolean(),
  updatedAt: z.iso.datetime(),
});

const pageFields = {
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(12),
  total: z.number().int().min(0),
};

export const listingPage = z.strictObject({ items: z.array(listingCard).max(12), ...pageFields });
export const ownListingPage = z.strictObject({ items: z.array(listingDetail).max(12), ...pageFields });
