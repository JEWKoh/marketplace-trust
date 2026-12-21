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
  /** The fraud score of trust, 0 to 1. Null when trust did not score the order. */
  fraudScore: number | null;
  /** False while a held or blocked order still has to be sent to moderation. */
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
  /** Changes the status only while it is still `from`, and clears queued. The score is kept when none is given. Null when the order is missing or has moved on. */
  transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null, fraudScore?: number): Promise<OrderRecord | null>;
  /** Held or blocked orders that moderation has not got yet, oldest first. */
  listUnqueued(limit: number): Promise<OrderRecord[]>;
  /** Sets queued while the status is still `status` (held or blocked) and queued is still false. Null otherwise. */
  markQueued(id: string, status: ItemStatus): Promise<OrderRecord | null>;
  /** What the fraud features need: the buyer's orders created at or after `since`, and the country of the buyer's latest order. */
  buyerActivity(buyerId: string, since: Date): Promise<{ ordersSince: number; lastCountry: string | null }>;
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
  /** The fraud score of trust, 0 to 1. Absent when there is none. */
  fraudScore?: number | undefined;
}

/** The seven numbers trust scores (contracts/trust/order-score.schema.ts). No text and no address. */
export interface ScoreInput {
  totalCents: number;
  itemCount: number;
  maxQuantity: number;
  accountAgeDays: number;
  ordersLast24h: number;
  hourUtc: number;
  countryChanged: 0 | 1;
}

/** Decides what happens to an order after it is saved. The implementation asks trust (F-ORD-06). */
export interface Scorer {
  score(input: ScoreInput): Promise<ScoreDecision>;
}

/** What moderation needs to know about a held or blocked order. `text` holds the total, the item count and the fraud score, never an address. */
export interface QueueItem {
  sourceType: "order";
  sourceId: string;
  text: string;
  status: "held" | "blocked";
  reason: string;
  priority: "normal" | "low";
}

/** Sends a queue item to moderation. Throws an AppError (E_UPSTREAM) when moderation does not take it. */
export interface ModerationClient {
  submit(item: QueueItem): Promise<void>;
}
