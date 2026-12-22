import { randomUUID } from "node:crypto";
import { AppError } from "../domain/errors.js";
import type {
  AuditRecord,
  Decision,
  IdentityClient,
  OwnerClient,
  OwnerStatus,
  Page,
  Priority,
  QueueItemRecord,
  QueueRepository,
  QueueStatus,
  SessionUser,
  SourceService,
  SourceType,
} from "../domain/ports.js";
import { sourceTypesOf } from "../domain/ports.js";

export const queuePageSize = 20;
export const auditPageSize = 20;

export interface QueueItemView {
  id: string;
  sourceService: SourceService;
  sourceType: SourceType;
  sourceId: string;
  ownerStatus: OwnerStatus;
  priority: Priority;
  status: QueueStatus;
  text: string;
  checks: Record<string, number>;
  reason: string;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  note: string | null;
}

export interface AuditEntryView {
  id: number;
  at: string;
  actorUserId: string;
  actorName: string;
  action: string;
  itemId: string;
  decision: Decision;
  note: string | null;
  outcome: string;
}

export interface ViewPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface SubmitInput {
  sourceService?: SourceService;
  sourceType: SourceType;
  sourceId: string;
  text: string;
  status: OwnerStatus;
  reason: string;
  priority: Priority;
  checks?: Record<string, number>;
}

function toView(row: QueueItemRecord): QueueItemView {
  return {
    id: row.id,
    sourceService: row.sourceService,
    sourceType: row.sourceType,
    sourceId: row.sourceId,
    ownerStatus: row.ownerStatus,
    priority: row.priority,
    status: row.status,
    text: row.textCopy,
    checks: row.checks,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt === null ? null : row.decidedAt.toISOString(),
    decidedBy: row.decidedBy,
    note: row.note,
  };
}

function toAuditView(row: AuditRecord): AuditEntryView {
  return { id: row.id, at: row.at.toISOString(), actorUserId: row.actorUserId, actorName: row.actorName, action: row.action, itemId: row.itemId, decision: row.decision, note: row.note, outcome: row.outcome };
}

function paged<T, U>(page: Page<T>, number: number, size: number, map: (row: T) => U): ViewPage<U> {
  return { items: page.items.map(map), page: number, pageSize: size, total: page.total };
}

/** The business rules of the queue and the decisions. It knows no HTTP and no SQL. */
export class ModerationService {
  private readonly queue: QueueRepository;
  private readonly identity: IdentityClient;
  private readonly owners: OwnerClient;
  private readonly now: () => Date;

  constructor(deps: { queue: QueueRepository; identity: IdentityClient; owners: OwnerClient; now: () => Date }) {
    this.queue = deps.queue;
    this.identity = deps.identity;
    this.owners = deps.owners;
    this.now = deps.now;
  }

  /** Asks identity who the cookie belongs to. E_UNAUTHENTICATED when there is no session, E_UPSTREAM when identity fails. */
  resolveSession(cookie: string): Promise<SessionUser> {
    if (cookie === "") return Promise.reject(new AppError("E_UNAUTHENTICATED"));
    return this.identity.resolveSession(cookie);
  }

  /**
   * Stores the item of an owner. The source service is the one of the token, so a body that names another service
   * or a type that the service does not own is E_FORBIDDEN and nothing is stored (NF-ZT-03). The same owner, type and
   * source id again returns the item that exists and changes nothing (F-MOD-01 R2, F-MOD-05 R2).
   */
  async submit(caller: SourceService, input: SubmitInput): Promise<{ item: QueueItemView; created: boolean }> {
    if (input.sourceService !== undefined && input.sourceService !== caller) throw new AppError("E_FORBIDDEN");
    if (!sourceTypesOf[caller].includes(input.sourceType)) throw new AppError("E_FORBIDDEN");
    const stored = await this.queue.insertIfNew({
      id: randomUUID(),
      sourceService: caller,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      ownerStatus: input.status,
      priority: input.priority,
      textCopy: input.text,
      checks: input.checks ?? {},
      reason: input.reason,
      createdAt: this.now(),
    });
    return { item: toView(stored.item), created: stored.created };
  }

  async list(page: number): Promise<ViewPage<QueueItemView>> {
    return paged(await this.queue.listOpen(page, queuePageSize), page, queuePageSize, toView);
  }

  async item(id: string): Promise<QueueItemView> {
    const row = await this.queue.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    return toView(row);
  }

  /**
   * Approve asks the owner for published, reject for blocked. Only when the owner confirmed is the item closed and
   * the audit entry written, in one transaction. When the owner does not confirm the item stays open and the moderator
   * can retry (E_UPSTREAM). The actor is the session user. A closed item is E_CONFLICT (F-MOD-03).
   */
  async decide(session: SessionUser, id: string, decision: Decision, note: string | undefined): Promise<QueueItemView> {
    const row = await this.queue.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    if (row.status !== "open") throw new AppError("E_CONFLICT");
    await this.owners.setStatus({ sourceService: row.sourceService, sourceType: row.sourceType, sourceId: row.sourceId }, decision === "approve" ? "published" : "blocked");
    const at = this.now();
    const text = note === undefined || note === "" ? null : note;
    const closed = await this.queue.close(
      row.id,
      { status: decision === "approve" ? "approved" : "rejected", decidedAt: at, decidedBy: session.userId, note: text },
      { at, actorUserId: session.userId, actorName: session.displayName, action: "decide", decision, note: text, outcome: decision === "approve" ? "published" : "blocked" },
    );
    if (closed === null) {
      await this.restoreWinner(row);
      throw new AppError("E_CONFLICT");
    }
    return toView(closed);
  }

  /**
   * Another moderator closed the item between our check and our close. Our call already changed the owner, so the owner
   * is set back to the status of the decision that won. Best effort: if it fails the answer is still E_CONFLICT.
   */
  private async restoreWinner(row: QueueItemRecord): Promise<void> {
    const winner = await this.queue.findById(row.id);
    if (winner === null || (winner.status !== "approved" && winner.status !== "rejected")) return;
    const status = winner.status === "approved" ? "published" : "blocked";
    await this.owners.setStatus({ sourceService: row.sourceService, sourceType: row.sourceType, sourceId: row.sourceId }, status).catch(() => undefined);
  }

  async audit(page: number): Promise<ViewPage<AuditEntryView>> {
    return paged(await this.queue.listAudit(page, auditPageSize), page, auditPageSize, toAuditView);
  }
}
