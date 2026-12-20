export const roles = ["buyer", "seller", "moderator"] as const;
export type Role = (typeof roles)[number];

export const itemStatuses = ["pending", "published", "held", "blocked"] as const;
export type ItemStatus = (typeof itemStatuses)[number];

export type Sort = "newest" | "price_asc" | "price_desc";

export interface Category {
  slug: string;
  name: string;
  sortOrder: number;
}

export interface ListingRecord {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  priceCents: number;
  categorySlug: string;
  categoryName: string;
  pictureKey: string;
  status: ItemStatus;
  holdReason: string | null;
  archived: boolean;
  /** False while a held or blocked listing still has to be sent to moderation (design.md section 2.4). */
  queued: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** A listing before it is scored. It is saved as pending. */
export interface NewListing {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  priceCents: number;
  categorySlug: string;
  pictureKey: string;
  createdAt: Date;
}

/** A listing written by the seed script. It is saved as published. */
export type SeedListing = NewListing;

export interface ListingPatch {
  title?: string;
  description?: string;
  priceCents?: number;
  categorySlug?: string;
  pictureKey?: string;
}

export interface SearchFilter {
  text?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: Sort;
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  total: number;
}

/** The categories and listings tables. One implementation for PostgreSQL and one fake for tests (NF-COD-01). */
export interface ListingRepository {
  listCategories(): Promise<Category[]>;
  insertPending(input: NewListing): Promise<ListingRecord>;
  findById(id: string): Promise<ListingRecord | null>;
  /** Applies the fields and puts the listing back to pending with no reason, only while its status is still `from`. Null when it is missing or has moved on. */
  revise(id: string, patch: ListingPatch, from: ItemStatus): Promise<ListingRecord | null>;
  /** Changes the status only while it is still `from`. Null when the listing is missing or has moved on. */
  transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<ListingRecord | null>;
  archive(id: string): Promise<ListingRecord | null>;
  /** Published and not archived listings only. */
  searchPublished(filter: SearchFilter): Promise<Page<ListingRecord>>;
  /** Newest first. "public" is published and not archived, "own" is every row of the seller. */
  listBySeller(sellerId: string, scope: "public" | "own", page: number, pageSize: number): Promise<Page<ListingRecord>>;
  /** Held and blocked listings that moderation has not got yet, oldest first (design.md section 2.4). */
  listUnqueued(limit: number): Promise<ListingRecord[]>;
  /** Sets queued while the status is still `status` and queued is still false. Null otherwise. */
  markQueued(id: string, status: ItemStatus): Promise<ListingRecord | null>;
  /** Adds the missing categories and listings in one transaction, as published. Returns how many were new. */
  saveSeed(categories: Category[], listings: SeedListing[]): Promise<{ categories: number; listings: number }>;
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

/** What catalog needs from identity. Every method answers or throws an AppError (E_UNAUTHENTICATED, E_NOT_FOUND, E_UPSTREAM). */
export interface IdentityClient {
  resolveSession(cookie: string): Promise<SessionUser>;
  lookupSeedUser(email: string): Promise<{ id: string }>;
  publicUser(id: string): Promise<PublicUser>;
}

export interface ScoreDecision {
  status: "published" | "held" | "blocked";
  holdReason: string | null;
}

/** Decides what happens to a listing after it is saved. The implementation asks trust (F-CAT-09). */
export interface Scorer {
  score(input: { title: string; description: string }): Promise<ScoreDecision>;
}

/** What moderation needs to know about a held or blocked listing. `text` is a copy of at most 2000 characters. */
export interface QueueItem {
  sourceType: "listing";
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
