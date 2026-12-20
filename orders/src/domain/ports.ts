export const roles = ["buyer", "seller", "moderator"] as const;
export type Role = (typeof roles)[number];

export const itemStatuses = ["pending", "published", "held", "blocked"] as const;
export type ItemStatus = (typeof itemStatuses)[number];

export interface Address {
  name: string;
  line1: string;
  city: string;
  postcode: string;
  country: string;
}

/** A line as it was when the order was placed: title and unit price are snapshots from catalog. */
export interface OrderLineRecord {
  listingId: string;
  sellerId: string;
  title: string;
  unitPriceCents: number;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: number;
  buyerId: string;
  buyerName: string;
  totalCents: number;
  address: Address;
  status: ItemStatus;
  holdReason: string | null;
  /** False while a held order still has to be sent to moderation. Part 4 never sets it (design.md section 2.4). */
  queued: boolean;
  createdAt: Date;
  updatedAt: Date;
  lines: OrderLineRecord[];
}

/** An order before it is scored. It is saved as pending. */
export interface NewOrder {
  id: string;
  buyerId: string;
  buyerName: string;
  totalCents: number;
  address: Address;
  lines: OrderLineRecord[];
  createdAt: Date;
}

/** An order written by the seed script. It is saved as published. */
export type SeedOrder = NewOrder;

/** One order as a seller sees it: only the seller's own lines. */
export interface SellerOrderRecord {
  id: string;
  orderNumber: number;
  buyerName: string;
  status: ItemStatus;
  createdAt: Date;
  lines: OrderLineRecord[];
}

export interface Page<T> {
  items: T[];
  total: number;
}

/** The orders and order_lines tables. One implementation for PostgreSQL and one fake for tests (NF-COD-01). */
export interface OrderRepository {
  /** Saves the order and its lines together, as pending. */
  insertPending(input: NewOrder): Promise<OrderRecord>;
  findById(id: string): Promise<OrderRecord | null>;
  /** Changes the status only while it is still `from`. Null when the order is missing or has moved on. */
  transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<OrderRecord | null>;
  /** The buyer's orders in every status, newest first. */
  listByBuyer(buyerId: string, page: number, pageSize: number): Promise<Page<OrderRecord>>;
  /** Published orders that have a line of the seller, newest first, with the seller's lines only. */
  listSellerOrders(sellerId: string, page: number, pageSize: number): Promise<Page<SellerOrderRecord>>;
  /** True when the buyer has a published order with the listing. */
  hasConfirmedOrder(buyerId: string, listingId: string): Promise<boolean>;
  /** Adds the missing orders in one transaction, as published. An order whose id exists is left alone. */
  saveSeed(orders: SeedOrder[]): Promise<{ orders: number }>;
  ping(): Promise<void>;
}

export interface SessionUser {
  userId: string;
  role: Role;
  displayName: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  displayName: string;
  role: Role;
}

/** What orders needs from identity. Every method answers or throws an AppError (E_UNAUTHENTICATED, E_NOT_FOUND, E_UPSTREAM). */
export interface IdentityClient {
  resolveSession(cookie: string): Promise<SessionUser>;
  lookupSeedUser(email: string): Promise<{ id: string }>;
  publicUser(id: string): Promise<PublicUser>;
}

/** The part of a listing that orders reads from catalog (contracts/catalog/internal-listing.schema.ts). */
export interface CatalogListing {
  id: string;
  sellerId: string;
  title: string;
  priceCents: number;
  status: ItemStatus;
  pictureKey: string;
}

/** What orders needs from catalog. Null when the listing does not exist, E_UPSTREAM when catalog fails. */
export interface CatalogClient {
  listing(id: string): Promise<CatalogListing | null>;
}

export interface ScoreDecision {
  status: "published" | "held" | "blocked";
  holdReason: string | null;
}

/** Decides what happens to an order after it is saved. Part 4 has one implementation that allows everything (D-25). */
export interface Scorer {
  score(input: { totalCents: number; itemCount: number }): Promise<ScoreDecision>;
}
