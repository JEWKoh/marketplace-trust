/** The 2 seeded buyers, found in identity by email (identity's seed accounts, SPEC.md section 4). */
export const seedBuyers = [
  { email: "buyer1@example.test", name: "Bea Buyer" },
  { email: "buyer2@example.test", name: "Ben Buyer" },
] as const;

export interface SeedOrderTemplate {
  /** Fixed, so that a second run finds the row and changes nothing. */
  id: string;
  buyerEmail: (typeof seedBuyers)[number]["email"];
  /** The listings are the 12 seeded listings of catalog, by their fixed ids. */
  lines: { listingId: string; quantity: number }[];
}

const listing = (n: number): string => `5eed0001-0000-4000-8000-${String(n).padStart(12, "0")}`;
const order = (n: number): string => `5eed0004-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** 6 confirmed orders, 3 per buyer. Each listing is bought by a buyer who is not its seller. */
export const seedOrders: SeedOrderTemplate[] = [
  { id: order(1), buyerEmail: "buyer1@example.test", lines: [{ listingId: listing(1), quantity: 1 }, { listingId: listing(3), quantity: 2 }] },
  { id: order(2), buyerEmail: "buyer1@example.test", lines: [{ listingId: listing(4), quantity: 1 }] },
  { id: order(3), buyerEmail: "buyer1@example.test", lines: [{ listingId: listing(8), quantity: 2 }, { listingId: listing(9), quantity: 1 }] },
  { id: order(4), buyerEmail: "buyer2@example.test", lines: [{ listingId: listing(2), quantity: 1 }] },
  { id: order(5), buyerEmail: "buyer2@example.test", lines: [{ listingId: listing(5), quantity: 1 }, { listingId: listing(6), quantity: 1 }] },
  { id: order(6), buyerEmail: "buyer2@example.test", lines: [{ listingId: listing(10), quantity: 1 }, { listingId: listing(12), quantity: 2 }] },
];

/** The address on every seeded order. It is a demo address. */
export const seedAddress = { line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" } as const;
