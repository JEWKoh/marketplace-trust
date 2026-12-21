export const roles = ["buyer", "seller", "moderator"] as const;
export type Role = (typeof roles)[number];

export const itemStatuses = ["pending", "published", "held", "blocked"] as const;
export type ItemStatus = (typeof itemStatuses)[number];

/** A message as stored. The hold reason stays inside the service: users see the status in words only. */
export interface MessageRecord {
  id: string;
  listingId: string;
  sellerId: string;
  buyerId: string;
  senderId: string;
  body: string;
  status: ItemStatus;
  holdReason: string | null;
  /** False while a held or blocked message still has to be sent to moderation (design.md section 2.4). */
  queued: boolean;
  createdAt: Date;
}

/** A message before it is scored. It is saved as pending. */
export interface NewMessage {
  id: string;
  listingId: string;
  sellerId: string;
  buyerId: string;
  senderId: string;
  body: string;
  createdAt: Date;
}

/** One thread, which is a listing and a buyer, with the last message the viewer may see. */
export interface ThreadRecord {
  listingId: string;
  sellerId: string;
  buyerId: string;
  lastMessage: MessageRecord;
}

export interface Page<T> {
  items: T[];
  total: number;
}

/** The messages table. One implementation for PostgreSQL and one fake for tests (NF-COD-01). */
export interface MessageRepository {
  insertPending(input: NewMessage): Promise<MessageRecord>;
  findById(id: string): Promise<MessageRecord | null>;
  /** Changes the status only while it is still `from`, and clears the queued flag. Null when the message is missing or has moved on. */
  transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<MessageRecord | null>;
  /** True when the thread (listing, buyer) has at least one published message. Held, blocked and pending ones do not count (NF-FS-01). */
  hasThread(listingId: string, buyerId: string): Promise<boolean>;
  /** The messages of one thread that the viewer may see, oldest first: published ones and the viewer's own. */
  listThread(listingId: string, buyerId: string, viewerId: string, page: number, pageSize: number): Promise<Page<MessageRecord>>;
  /** The threads of the user, newest first, each with the last message the user may see. */
  listInbox(userId: string, page: number, pageSize: number): Promise<Page<ThreadRecord>>;
  /** Held or blocked messages that moderation has not got yet, oldest first. */
  listUnqueued(limit: number): Promise<MessageRecord[]>;
  /** Pending messages created before the given time, oldest first. A send whose update failed leaves one behind. */
  listStalePending(before: Date, limit: number): Promise<MessageRecord[]>;
  /** Sets queued while the message is still held or blocked with the given status and not queued. Null otherwise. */
  markQueued(id: string, status: ItemStatus): Promise<MessageRecord | null>;
  ping(): Promise<void>;
}

export const sentimentLabels = ["positive", "mixed", "negative"] as const;
export type SentimentLabel = (typeof sentimentLabels)[number];

/** A product review as stored. The hold reason stays inside the service. */
export interface ReviewRecord {
  id: string;
  listingId: string;
  sellerId: string;
  buyerId: string;
  /** The display name of the author, copied from identity when the review is saved. */
  authorName: string;
  stars: number;
  body: string;
  /** Null until trust has scored the text. A label never changes the status by itself. */
  sentimentLabel: SentimentLabel | null;
  pPositive: number | null;
  /** True when stars and text disagree. A published review with this flag is sent to moderation at low priority. */
  disagreement: boolean;
  status: ItemStatus;
  holdReason: string | null;
  /** False while an item that moderation needs (held, blocked, or published with disagreement) is not sent yet. */
  queued: boolean;
  createdAt: Date;
}

/** A review before it is scored. It is saved as pending. */
export interface NewReview {
  id: string;
  listingId: string;
  sellerId: string;
  buyerId: string;
  authorName: string;
  stars: number;
  body: string;
  createdAt: Date;
}

/** What scoring made of a review. */
export interface ReviewVerdict {
  status: Exclude<ItemStatus, "pending">;
  holdReason: string | null;
  sentiment: { label: SentimentLabel; pPositive: number } | null;
  disagreement: boolean;
}

/** Counts over published reviews. */
export interface ReviewTally {
  count: number;
  starsTotal: number;
  positive: number;
  mixed: number;
  negative: number;
}

/** The reviews of one listing or of all listings of one seller. */
export type ReviewScope = { listingId: string } | { sellerId: string };

/** The product_reviews table. One implementation for PostgreSQL and one fake for tests (NF-COD-01). */
export interface ReviewRepository {
  /** Saves the review as pending. Null when the buyer already reviewed the listing (one review per buyer and listing). */
  insertPending(input: NewReview): Promise<ReviewRecord | null>;
  findById(id: string): Promise<ReviewRecord | null>;
  /** True when the buyer has a review of the listing in any status. */
  hasReview(listingId: string, buyerId: string): Promise<boolean>;
  /** Stores the result of scoring while the status is still `from`, and clears the queued flag. Null when missing or moved on. */
  settle(id: string, from: ItemStatus, verdict: ReviewVerdict): Promise<ReviewRecord | null>;
  /** A change made by moderation while the status is still `from`. The item counts as queued, because moderation knows it. */
  transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<ReviewRecord | null>;
  /** Published reviews of a listing, newest first. */
  listPublished(listingId: string, page: number, pageSize: number): Promise<Page<ReviewRecord>>;
  tally(scope: ReviewScope): Promise<ReviewTally>;
  /** Created time and label of the published reviews of a seller from the given time on. */
  publishedSince(sellerId: string, since: Date): Promise<{ createdAt: Date; sentimentLabel: SentimentLabel | null }[]>;
  /** Items that moderation has not got yet, oldest first: held or blocked reviews, and published ones with disagreement. */
  listUnqueued(limit: number): Promise<ReviewRecord[]>;
  /** Pending reviews created before the given time, oldest first. */
  listStalePending(before: Date, limit: number): Promise<ReviewRecord[]>;
  /** Sets queued while the review has the given status, needs moderation and is not queued. Null otherwise. */
  markQueued(id: string, status: ItemStatus): Promise<ReviewRecord | null>;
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

/** What community needs from identity. Every method answers or throws an AppError (E_UNAUTHENTICATED, E_NOT_FOUND, E_UPSTREAM). */
export interface IdentityClient {
  resolveSession(cookie: string): Promise<SessionUser>;
  lookupSeedUser(email: string): Promise<{ id: string }>;
  publicUser(id: string): Promise<PublicUser>;
}

/** The part of a listing that community reads from catalog (contracts/catalog/internal-listing.schema.ts). */
export interface CatalogListing {
  id: string;
  sellerId: string;
  title: string;
  priceCents: number;
  status: ItemStatus;
  pictureKey: string;
}

/** What community needs from catalog. Null when the listing does not exist, E_UPSTREAM when catalog fails. */
export interface CatalogClient {
  listing(id: string): Promise<CatalogListing | null>;
}

export interface ScoreDecision {
  status: "published" | "held" | "blocked";
  holdReason: string | null;
  /** Reviews only: the label and the positive probability of the text. */
  sentiment?: { label: SentimentLabel; pPositive: number };
  /** Reviews only: stars and text disagree (SPEC.md section 4). */
  disagreement?: boolean;
}

/** Decides what happens to a text after it is saved. Throws when trust cannot answer. */
export interface Scorer {
  score(input: { context: "message" | "review"; text: string; stars?: number }): Promise<ScoreDecision>;
}

/** What community needs from orders. True when the buyer has a confirmed order for the listing. E_UPSTREAM when orders fails. */
export interface OrdersClient {
  eligible(buyerId: string, listingId: string): Promise<boolean>;
}

/**
 * What moderation needs to know about an item. `text` is a copy of at most 2000 characters. The status is `published`
 * only for a review whose stars and text disagree, which is sent at low priority and stays published.
 */
export interface QueueItem {
  sourceType: "message" | "review";
  sourceId: string;
  text: string;
  status: "held" | "blocked" | "published";
  reason: string;
  priority: "normal" | "low";
}

/** Sends a queue item to moderation. Throws an AppError (E_UPSTREAM) when moderation does not take it. */
export interface ModerationClient {
  submit(item: QueueItem): Promise<void>;
}
