export const roles = ["buyer", "seller", "moderator"] as const;
export type Role = (typeof roles)[number];

/** Who a session belongs to, as identity answers. Moderation only reads it, and never stores more than the id and the name in an audit entry. */
export interface SessionUser {
  userId: string;
  role: Role;
  displayName: string;
  createdAt: string;
}

export interface IdentityClient {
  /** E_UNAUTHENTICATED when there is no session, E_UPSTREAM when identity does not answer with a valid body. */
  resolveSession(cookie: string): Promise<SessionUser>;
}

export const sourceServices = ["catalog", "community", "orders"] as const;
export type SourceService = (typeof sourceServices)[number];

export const sourceTypes = ["listing", "message", "review", "order"] as const;
export type SourceType = (typeof sourceTypes)[number];

/** The source types each owner may claim. The token decides the owner (SPEC.md section 6.4). */
export const sourceTypesOf: Record<SourceService, readonly SourceType[]> = {
  catalog: ["listing"],
  community: ["message", "review"],
  orders: ["order"],
};

export const ownerStatuses = ["held", "blocked", "published"] as const;
export type OwnerStatus = (typeof ownerStatuses)[number];

export const priorities = ["normal", "low"] as const;
export type Priority = (typeof priorities)[number];

export const queueStatuses = ["open", "approved", "rejected"] as const;
export type QueueStatus = (typeof queueStatuses)[number];

export type Decision = "approve" | "reject";

/** A queue item as stored: a copy of the text, the scores, the reason and the owner status, and no link to another service. */
export interface QueueItemRecord {
  id: string;
  sourceService: SourceService;
  sourceType: SourceType;
  sourceId: string;
  ownerStatus: OwnerStatus;
  priority: Priority;
  status: QueueStatus;
  textCopy: string;
  checks: Record<string, number>;
  reason: string;
  createdAt: Date;
  decidedAt: Date | null;
  decidedBy: string | null;
  note: string | null;
}

export interface NewQueueItem {
  id: string;
  sourceService: SourceService;
  sourceType: SourceType;
  sourceId: string;
  ownerStatus: OwnerStatus;
  priority: Priority;
  textCopy: string;
  checks: Record<string, number>;
  reason: string;
  createdAt: Date;
}

export interface AuditRecord {
  id: number;
  at: Date;
  actorUserId: string;
  actorName: string;
  action: string;
  itemId: string;
  decision: Decision;
  note: string | null;
  outcome: string;
}

export interface NewAudit {
  at: Date;
  actorUserId: string;
  actorName: string;
  action: string;
  decision: Decision;
  note: string | null;
  outcome: string;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface QueueRepository {
  /** Stores the item, or returns the one that exists for the same owner, type and source id and changes nothing. */
  insertIfNew(input: NewQueueItem): Promise<{ item: QueueItemRecord; created: boolean }>;
  findById(id: string): Promise<QueueItemRecord | null>;
  /** Open items, normal priority first, then low, oldest first. */
  listOpen(page: number, pageSize: number): Promise<Page<QueueItemRecord>>;
  /**
   * Closes the item while it is still open and writes the audit entry, both or neither (one transaction).
   * Null when the item is missing or was closed meanwhile.
   */
  close(id: string, closing: { status: "approved" | "rejected"; decidedAt: Date; decidedBy: string; note: string | null }, audit: NewAudit): Promise<QueueItemRecord | null>;
  /** Audit entries, newest first. */
  listAudit(page: number, pageSize: number): Promise<Page<AuditRecord>>;
  ping(): Promise<void>;
}

/** What moderation asks an owner to do. Only these two statuses exist on the link (SPEC.md section 6.1 rule 3). */
export type OwnerStatusChange = "published" | "blocked";

export interface OwnerClient {
  /** Resolves when the owner confirmed exactly this status. Throws an AppError (E_UPSTREAM) otherwise. */
  setStatus(item: { sourceService: SourceService; sourceType: SourceType; sourceId: string }, status: OwnerStatusChange): Promise<void>;
}
