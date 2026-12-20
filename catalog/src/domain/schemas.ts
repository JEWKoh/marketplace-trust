import { z } from "zod";
import { errorStatus } from "./errors.js";
import { pictureKeys } from "./pictures.js";

/**
 * Strict request schemas. An unknown field is E_VALIDATION (NF-SEC-01). Caps are from SPEC.md section 4.
 * Text is checked and never changed: no trimming, so what is saved equals what was sent (NF-SEC-11).
 */
const title = z.string().min(1).max(80);
const description = z.string().min(1).max(2000);
const priceCents = z.number().int().min(100).max(1_000_000);
const categorySlug = z.string().regex(/^[a-z0-9-]{1,40}$/);
const pictureKey = z.enum(pictureKeys);

export const createListingRequest = z.strictObject({ title, description, priceCents, categorySlug, pictureKey });

export const updateListingRequest = z
  .strictObject({
    title: title.optional(),
    description: description.optional(),
    priceCents: priceCents.optional(),
    categorySlug: categorySlug.optional(),
    pictureKey: pictureKey.optional(),
  })
  .refine((body) => Object.keys(body).length > 0);

/** Moderation may set these two and nothing else (SPEC.md section 6.1 rule 3). */
export const statusChangeRequest = z.strictObject({ status: z.enum(["published", "blocked"]) });

export const emptyRequest = z.strictObject({});

const priceText = z
  .string()
  .regex(/^\d{1,7}$/)
  .refine((value) => Number(value) >= 100 && Number(value) <= 1_000_000)
  .transform(Number);

const pageText = z
  .string()
  .regex(/^\d{1,4}$/)
  .refine((value) => Number(value) >= 1)
  .transform(Number);

export const pageQuery = z.strictObject({ page: pageText.optional() });

/** GET /v1/listings: the home feed is feed=home alone, a search uses the other fields. */
export const listingQuery = z.union([
  z.strictObject({ feed: z.literal("home") }),
  z.strictObject({
    q: z.string().max(80).optional(),
    category: categorySlug.optional(),
    minPrice: priceText.optional(),
    maxPrice: priceText.optional(),
    sort: z.enum(["newest", "price_asc", "price_desc"]).optional(),
    page: pageText.optional(),
  }),
]);

export const listingIdParam = z.uuid();

export const sellerIdParam = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** What a scorer may answer. Anything else counts as unavailable and the listing stays held (NF-ZT-05). */
export const scoreDecision = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("published"), holdReason: z.null() }),
  z.strictObject({ status: z.literal("held"), holdReason: z.string().min(1).max(60) }),
  z.strictObject({ status: z.literal("blocked"), holdReason: z.string().min(1).max(60) }),
]);

const sessionUser = z.strictObject({
  userId: z.string().min(1).max(64),
  role: z.enum(["buyer", "seller", "moderator"]),
  displayName: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
});

export const sessionResolveResponse = sessionUser;
export const userLookupResponse = z.strictObject({ id: z.string().min(1).max(64) });
export const userByIdResponse = z.strictObject({
  id: z.string().min(1).max(64),
  displayName: z.string().min(1).max(60),
  role: z.enum(["buyer", "seller", "moderator"]),
});

/** The body of an error answer from another service (SPEC.md section 5.3). */
export const errorBody = z.strictObject({
  error: z.strictObject({
    code: z.enum(Object.keys(errorStatus) as [keyof typeof errorStatus, ...(keyof typeof errorStatus)[]]),
    message: z.string().min(1).max(200),
    requestId: z.uuid(),
  }),
});
