import type { Role } from "./ports.js";

/** Fictional accounts on the reserved example.test domain (SPEC.md section 4: 2 buyers, 4 sellers, 1 moderator). */
export const seedAccounts: readonly { name: string; email: string; role: Role }[] = [
  { name: "Bea Buyer", email: "buyer1@example.test", role: "buyer" },
  { name: "Ben Buyer", email: "buyer2@example.test", role: "buyer" },
  { name: "Sana Seller", email: "seller1@example.test", role: "seller" },
  { name: "Sam Seller", email: "seller2@example.test", role: "seller" },
  { name: "Sofia Seller", email: "seller3@example.test", role: "seller" },
  { name: "Seth Seller", email: "seller4@example.test", role: "seller" },
  { name: "Mia Moderator", email: "moderator1@example.test", role: "moderator" },
];

export const seedEmailDomain = "@example.test";
