import type { z } from "zod";
import type { responseSchema as categoriesSchema } from "../../../../contracts/catalog/categories.schema";
import type { listingDetail } from "../../../../contracts/catalog/listing-fields";
import type { responseSchema as picturesSchema } from "../../../../contracts/catalog/pictures.schema";

export type FakeListing = z.infer<typeof listingDetail>;

/** The 4 categories of the seed, in display order (SPEC.md section 4). */
export const fakeCategories: z.infer<typeof categoriesSchema>["categories"] = [
  { slug: "home", name: "Home and kitchen" },
  { slug: "outdoors", name: "Outdoors" },
  { slug: "stationery", name: "Stationery" },
  { slug: "accessories", name: "Accessories" },
];

/** The 12 built-in pictures with the alt text that catalog serves. */
export const fakePictures: z.infer<typeof picturesSchema>["pictures"] = [
  { key: "mug", alt: "A round stoneware mug with a handle" },
  { key: "teapot", alt: "A ceramic teapot with a lid and a spout" },
  { key: "lamp", alt: "A table lamp with a round shade" },
  { key: "backpack", alt: "A canvas backpack with two front pockets" },
  { key: "chair", alt: "A folding camp chair with armrests" },
  { key: "bottle", alt: "A steel water bottle with a screw cap" },
  { key: "notebook", alt: "A linen notebook with a ribbon marker" },
  { key: "pen", alt: "A brass fountain pen with a cap" },
  { key: "clock", alt: "A round desk clock with two hands" },
  { key: "scarf", alt: "A wool scarf with fringed ends" },
  { key: "hat", alt: "A felt hat with a short brim" },
  { key: "gloves", alt: "A pair of knitted gloves" },
];

const sellers = ["Sana Seller", "Sam Seller", "Sofia Seller", "Seth Seller"] as const;

/** [title, description, price in cents, category slug, picture key, seller index] */
const rows = [
  ["Stoneware Mug", "A hand glazed mug that holds 300 ml. Dishwasher safe.", 1800, "home", "mug", 0],
  ["Ceramic Teapot", "A teapot for two cups with a lid that stays put.", 3400, "home", "teapot", 0],
  ["Linen Notebook", "A notebook with 96 lined pages and a ribbon marker.", 1200, "stationery", "notebook", 0],
  ["Table Lamp", "A small lamp with a round shade and a cloth cord.", 4500, "home", "lamp", 1],
  ["Canvas Backpack", "A day pack with two front pockets and padded straps.", 5900, "outdoors", "backpack", 1],
  ["Brass Fountain Pen", "A pen with a capped nib. Fills from a small cartridge.", 2600, "stationery", "pen", 1],
  ["Folding Camp Chair", "A light chair with armrests that folds flat for the car.", 3900, "outdoors", "chair", 2],
  ["Steel Water Bottle", "A 750 ml bottle with a screw cap. Keeps water cold for a day.", 2200, "outdoors", "bottle", 2],
  ["Wool Scarf", "A long scarf with fringed ends in a soft grey.", 2800, "accessories", "scarf", 2],
  ["Desk Clock", "A quiet round clock for a desk or a shelf.", 2100, "stationery", "clock", 3],
  ["Felt Hat", "A hat with a short brim, made from pressed felt.", 3100, "accessories", "hat", 3],
  ["Knitted Gloves", "Warm gloves in a plain knit. One size fits most.", 1900, "accessories", "gloves", 3],
] as const;

/** 12 published listings, newest first, 3 per seller. Same shape as the seed of catalog. */
export const fakeListings: FakeListing[] = rows.map(([title, description, priceCents, categorySlug, pictureKey, seller], index) => {
  const when = new Date(Date.UTC(2026, 0, 31 - index, 12)).toISOString();
  return {
    id: `5eed0001-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    title,
    description,
    priceCents,
    categorySlug,
    categoryName: fakeCategories.find((category) => category.slug === categorySlug)?.name ?? categorySlug,
    pictureKey,
    sellerId: `u-seller-${seller + 1}`,
    sellerName: sellers[seller],
    status: "published",
    holdReason: null,
    archived: false,
    createdAt: when,
    updatedAt: when,
  };
});

const cookiePrefix = "fake-session=";

/** The cookie that the fake client accepts as the session of a user. */
export function fakeSessionCookie(userId: string): string {
  return `${cookiePrefix}${userId}`;
}

/** The user id inside a fake cookie, or null. */
export function fakeUserOf(cookie: string | undefined): string | null {
  return cookie?.startsWith(cookiePrefix) === true && cookie.length > cookiePrefix.length ? cookie.slice(cookiePrefix.length) : null;
}
