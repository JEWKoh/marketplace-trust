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
}

/** Decides what happens to a text after it is saved. Throws when trust cannot answer. */
export interface Scorer {
  score(input: { context: "message" | "review"; text: string; stars?: number }): Promise<ScoreDecision>;
}

/** What moderation needs to know about a held or blocked item. `text` is a copy of at most 2000 characters. */
export interface QueueItem {
  sourceType: "message" | "review";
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
