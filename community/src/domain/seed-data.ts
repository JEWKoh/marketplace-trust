/** The 2 seeded buyers, found in identity by email (identity's seed accounts, SPEC.md section 4). */
export const seedBuyers = [
  { email: "buyer1@example.test", name: "Bea Buyer" },
  { email: "buyer2@example.test", name: "Ben Buyer" },
] as const;

export interface SeedReviewTemplate {
  buyerEmail: (typeof seedBuyers)[number]["email"];
  /** One of the 12 seeded listings of catalog, by its fixed id. The buyer has a seeded order for it (orders seed). */
  listingId: string;
  stars: number;
  body: string;
}

const listing = (n: number): string => `5eed0001-0000-4000-8000-${String(n).padStart(12, "0")}`;

/**
 * 8 reviews on listings that the buyers bought in the orders seed. Original text. The review of the backpack has 5
 * stars and an unhappy text, so trust sends it to moderation at low priority (F-COM-08). No review is by the seller of its listing.
 */
export const seedReviews: SeedReviewTemplate[] = [
  { buyerEmail: "buyer1@example.test", listingId: listing(1), stars: 5, body: "Keeps my tea hot and the glaze is lovely. Would buy again." },
  { buyerEmail: "buyer1@example.test", listingId: listing(3), stars: 4, body: "Good paper and a handy ribbon marker." },
  { buyerEmail: "buyer1@example.test", listingId: listing(4), stars: 5, body: "Soft light and a sturdy base. It arrived well packed." },
  { buyerEmail: "buyer1@example.test", listingId: listing(8), stars: 2, body: "Disappointing. The cap leaks and the paint chipped after a week." },
  { buyerEmail: "buyer2@example.test", listingId: listing(2), stars: 4, body: "Pours well but the lid is a little loose." },
  { buyerEmail: "buyer2@example.test", listingId: listing(5), stars: 5, body: "Terrible stitching. The strap broke on the first day." },
  { buyerEmail: "buyer2@example.test", listingId: listing(6), stars: 3, body: "Writes smoothly, however the cartridge ran dry quickly." },
  { buyerEmail: "buyer2@example.test", listingId: listing(10), stars: 5, body: "Quiet and accurate. It looks great on my desk." },
];
