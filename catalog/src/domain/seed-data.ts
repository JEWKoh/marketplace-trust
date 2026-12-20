import type { Category } from "./ports.js";

/** The 4 seeded categories in display order (SPEC.md section 4). */
export const seedCategories: Category[] = [
  { slug: "home", name: "Home and kitchen", sortOrder: 1 },
  { slug: "outdoors", name: "Outdoors", sortOrder: 2 },
  { slug: "stationery", name: "Stationery", sortOrder: 3 },
  { slug: "accessories", name: "Accessories", sortOrder: 4 },
];

/** The 4 seeded sellers, found in identity by email (identity's seed accounts, SPEC.md section 4). */
export const seedSellers = [
  { email: "seller1@example.test", name: "Sana Seller" },
  { email: "seller2@example.test", name: "Sam Seller" },
  { email: "seller3@example.test", name: "Sofia Seller" },
  { email: "seller4@example.test", name: "Seth Seller" },
] as const;

export interface SeedListingTemplate {
  /** Fixed, so that a second run finds the row and changes nothing. */
  id: string;
  sellerEmail: (typeof seedSellers)[number]["email"];
  title: string;
  description: string;
  priceCents: number;
  categorySlug: string;
  pictureKey: string;
}

/** 12 listings, 3 per seller, one per picture. Original text, no real products or brands. */
export const seedListings: SeedListingTemplate[] = [
  { id: "5eed0001-0000-4000-8000-000000000001", sellerEmail: "seller1@example.test", title: "Stoneware Mug", description: "A hand glazed mug that holds 300 ml. Dishwasher safe.", priceCents: 1800, categorySlug: "home", pictureKey: "mug" },
  { id: "5eed0001-0000-4000-8000-000000000002", sellerEmail: "seller1@example.test", title: "Ceramic Teapot", description: "A teapot for two cups with a lid that stays put.", priceCents: 3400, categorySlug: "home", pictureKey: "teapot" },
  { id: "5eed0001-0000-4000-8000-000000000003", sellerEmail: "seller1@example.test", title: "Linen Notebook", description: "A notebook with 96 lined pages and a ribbon marker.", priceCents: 1200, categorySlug: "stationery", pictureKey: "notebook" },
  { id: "5eed0001-0000-4000-8000-000000000004", sellerEmail: "seller2@example.test", title: "Table Lamp", description: "A small lamp with a round shade and a cloth cord.", priceCents: 4500, categorySlug: "home", pictureKey: "lamp" },
  { id: "5eed0001-0000-4000-8000-000000000005", sellerEmail: "seller2@example.test", title: "Canvas Backpack", description: "A day pack with two front pockets and padded straps.", priceCents: 5900, categorySlug: "outdoors", pictureKey: "backpack" },
  { id: "5eed0001-0000-4000-8000-000000000006", sellerEmail: "seller2@example.test", title: "Brass Fountain Pen", description: "A pen with a capped nib. Fills from a small cartridge.", priceCents: 2600, categorySlug: "stationery", pictureKey: "pen" },
  { id: "5eed0001-0000-4000-8000-000000000007", sellerEmail: "seller3@example.test", title: "Folding Camp Chair", description: "A light chair with armrests that folds flat for the car.", priceCents: 3900, categorySlug: "outdoors", pictureKey: "chair" },
  { id: "5eed0001-0000-4000-8000-000000000008", sellerEmail: "seller3@example.test", title: "Steel Water Bottle", description: "A 750 ml bottle with a screw cap. Keeps water cold for a day.", priceCents: 2200, categorySlug: "outdoors", pictureKey: "bottle" },
  { id: "5eed0001-0000-4000-8000-000000000009", sellerEmail: "seller3@example.test", title: "Wool Scarf", description: "A long scarf with fringed ends in a soft grey.", priceCents: 2800, categorySlug: "accessories", pictureKey: "scarf" },
  { id: "5eed0001-0000-4000-8000-000000000010", sellerEmail: "seller4@example.test", title: "Desk Clock", description: "A quiet round clock for a desk or a shelf.", priceCents: 2100, categorySlug: "stationery", pictureKey: "clock" },
  { id: "5eed0001-0000-4000-8000-000000000011", sellerEmail: "seller4@example.test", title: "Felt Hat", description: "A hat with a short brim, made from pressed felt.", priceCents: 3100, categorySlug: "accessories", pictureKey: "hat" },
  { id: "5eed0001-0000-4000-8000-000000000012", sellerEmail: "seller4@example.test", title: "Knitted Gloves", description: "Warm gloves in a plain knit. One size fits most.", priceCents: 1900, categorySlug: "accessories", pictureKey: "gloves" },
];
