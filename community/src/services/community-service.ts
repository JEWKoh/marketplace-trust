import { randomUUID } from "node:crypto";
import { AppError } from "../domain/errors.js";
import type { CatalogClient, IdentityClient, ItemStatus, MessageRecord, MessageRepository, ModerationClient, Page, ScoreDecision, Scorer, SessionUser, ThreadRecord } from "../domain/ports.js";
import { scoreDecision } from "../domain/schemas.js";
import { canTransition } from "../domain/status.js";

export const pageSize = 20;
export const resendBatchSize = 50;
const queueTextLimit = 2000;
const trustUnavailable = "trust_unavailable";
/** A pending message younger than this may still be in its own send, so the resend leaves it alone. */
const stalePendingMs = 60_000;

/** What a participant sees. The hold reason stays inside the service: the status is shown in words only. */
export interface MessageView {
  id: string;
  listingId: string;
  buyerId: string;
  senderId: string;
  body: string;
  status: ItemStatus;
  createdAt: string;
}

export interface ThreadView {
  listingId: string;
  buyerId: string;
  sellerId: string;
  lastMessage: MessageView;
}

export interface ViewPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface SendMessageInput {
  listingId: string;
  buyerId?: string;
  body: string;
}

function toView(row: MessageRecord): MessageView {
  return { id: row.id, listingId: row.listingId, buyerId: row.buyerId, senderId: row.senderId, body: row.body, status: row.status, createdAt: row.createdAt.toISOString() };
}

function toThreadView(row: ThreadRecord): ThreadView {
  return { listingId: row.listingId, buyerId: row.buyerId, sellerId: row.sellerId, lastMessage: toView(row.lastMessage) };
}

function paged<T, U>(page: Page<T>, number: number, map: (row: T) => U): ViewPage<U> {
  return { items: page.items.map(map), page: number, pageSize, total: page.total };
}

/** The business rules of messages. It knows no HTTP and no SQL. */
export class CommunityService {
  private readonly messages: MessageRepository;
  private readonly identity: IdentityClient;
  private readonly catalog: CatalogClient;
  private readonly scorer: Scorer;
  private readonly moderation: ModerationClient;
  private readonly now: () => Date;
  private readonly warn: (code: string) => void;

  constructor(deps: { messages: MessageRepository; identity: IdentityClient; catalog: CatalogClient; scorer: Scorer; moderation: ModerationClient; now: () => Date; warn?: (code: string) => void }) {
    this.messages = deps.messages;
    this.identity = deps.identity;
    this.catalog = deps.catalog;
    this.scorer = deps.scorer;
    this.moderation = deps.moderation;
    this.now = deps.now;
    this.warn = deps.warn ?? (() => undefined);
  }

  /** Asks identity who the cookie belongs to. E_UNAUTHENTICATED when there is no session, E_UPSTREAM when identity fails. */
  resolveSession(cookie: string): Promise<SessionUser> {
    if (cookie === "") return Promise.reject(new AppError("E_UNAUTHENTICATED"));
    return this.identity.resolveSession(cookie);
  }

  /**
   * Reads the listing from catalog (E_UPSTREAM when catalog fails, E_NOT_FOUND unless it is published), decides who
   * the buyer of the thread is, saves the message as pending, scores it and sets the final status. The seller of
   * the listing may only answer in a thread that has a published message. Nothing is saved when a rule refuses the message.
   */
  async send(session: SessionUser, input: SendMessageInput): Promise<MessageView> {
    const listing = await this.catalog.listing(input.listingId);
    if (listing === null || listing.status !== "published") throw new AppError("E_NOT_FOUND");
    const isSeller = session.role === "seller" && listing.sellerId === session.userId;
    let buyerId = session.userId;
    if (isSeller) {
      if (input.buyerId === undefined || !(await this.messages.hasThread(listing.id, input.buyerId))) throw new AppError("E_FORBIDDEN");
      buyerId = input.buyerId;
    } else if (input.buyerId !== undefined && input.buyerId !== session.userId) {
      throw new AppError("E_FORBIDDEN");
    }
    const saved = await this.messages.insertPending({
      id: randomUUID(),
      listingId: listing.id,
      sellerId: listing.sellerId,
      buyerId,
      senderId: session.userId,
      body: input.body,
      createdAt: this.now(),
    });
    const done = await this.scoreAndSet(saved);
    return toView((await this.enqueue(done)) ?? done);
  }

  /** The threads of the user, newest first. A message of the other side is shown only when it is published (NF-FS-01). */
  async inbox(session: SessionUser, page: number): Promise<ViewPage<ThreadView>> {
    return paged(await this.messages.listInbox(session.userId, page, pageSize), page, toThreadView);
  }

  /** E_NOT_FOUND when the viewer sees no message of the thread, so the existence of a thread is not revealed (SPEC.md section 5.4). */
  async thread(session: SessionUser, listingId: string, buyerId: string, page: number): Promise<ViewPage<MessageView>> {
    const rows = await this.messages.listThread(listingId, buyerId, session.userId, page, pageSize);
    if (rows.total === 0) throw new AppError("E_NOT_FOUND");
    return paged(rows, page, toView);
  }

  /** Moderation sets published or blocked on an existing message. The same change twice is success and writes nothing. */
  async setMessageStatus(id: string, status: "published" | "blocked"): Promise<{ id: string; status: ItemStatus; holdReason: string | null }> {
    const row = await this.messages.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    if (row.status === status) return { id: row.id, status: row.status, holdReason: row.holdReason };
    if (!canTransition(row.status, status)) throw new AppError("E_CONFLICT");
    const reason = status === "published" ? null : row.holdReason;
    const changed = await this.messages.transition(row.id, row.status, status, reason);
    if (changed === null) throw new AppError("E_CONFLICT");
    return { id: changed.id, status: changed.status, holdReason: changed.holdReason };
  }

  /**
   * Runs every 60 seconds (queue-timer.ts). A message still pending after 60 seconds (its update failed) is
   * scored first, so it never stays hidden and unseen by moderation. A message held with trust_unavailable is scored again first. A message
   * that trust still cannot score stays as it is and is not sent. Everything else that moderation has not got yet
   * is sent. After the first message that trust cannot score, the run does not ask trust again, so an outage cannot
   * make one run last longer than its 60 second interval. The state is in the database, so a restart loses nothing.
   */
  async resendDue(): Promise<void> {
    let trustDown = false;
    const cutoff = new Date(this.now().getTime() - stalePendingMs);
    for (const row of await this.messages.listStalePending(cutoff, resendBatchSize)) {
      if (trustDown) break;
      const decision = await this.decide(row);
      if (decision.holdReason === trustUnavailable) trustDown = true;
      const current = await this.messages.transition(row.id, "pending", decision.status, decision.holdReason);
      if (current !== null) await this.enqueue(current);
    }
    for (const row of await this.messages.listUnqueued(resendBatchSize)) {
      let current: MessageRecord | null = row;
      if (row.status === "held" && row.holdReason === trustUnavailable) {
        if (trustDown) continue;
        const decision = await this.decide(row);
        if (decision.status === "held" && decision.holdReason === trustUnavailable) {
          trustDown = true;
          continue;
        }
        current = await this.messages.transition(row.id, "held", decision.status, decision.holdReason);
      }
      if (current !== null) await this.enqueue(current);
    }
  }

  /**
   * Sends a held or blocked message to moderation and marks it queued. When moderation does not take it the
   * message stays held, not queued, and `resendDue` tries again. Never throws.
   */
  private async enqueue(row: MessageRecord): Promise<MessageRecord | null> {
    if (row.queued || (row.status !== "held" && row.status !== "blocked")) return null;
    // Trust has not decided yet. The message waits for the next resend, which scores it again first.
    if (row.holdReason === trustUnavailable) return null;
    try {
      await this.moderation.submit({
        sourceType: "message",
        sourceId: row.id,
        text: row.body.slice(0, queueTextLimit),
        status: row.status,
        reason: row.holdReason ?? "none",
        priority: "normal",
      });
      return await this.messages.markQueued(row.id, row.status);
    } catch {
      this.warn("moderation_unavailable"); // a code only, never the message text
      return null;
    }
  }

  private async scoreAndSet(pending: MessageRecord): Promise<MessageRecord> {
    const decision = await this.decide(pending);
    const done = await this.messages.transition(pending.id, "pending", decision.status, decision.holdReason);
    if (done === null) throw new AppError("E_CONFLICT");
    return done;
  }

  /** Asks the scorer and keeps the message held when it fails or answers something that is not a decision (NF-ZT-05). */
  private async decide(row: MessageRecord): Promise<ScoreDecision> {
    try {
      const parsed = scoreDecision.safeParse(await this.scorer.score({ context: "message", text: row.body }));
      if (parsed.success) return parsed.data;
    } catch {
      // The scorer is unavailable. The message stays held and the other side never sees it.
    }
    return { status: "held", holdReason: trustUnavailable };
  }
}
