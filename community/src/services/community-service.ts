import { randomUUID } from "node:crypto";
import { AppError } from "../domain/errors.js";
import type {
  CatalogClient,
  IdentityClient,
  ItemStatus,
  MessageRecord,
  MessageRepository,
  ModerationClient,
  OrdersClient,
  Page,
  ReviewRecord,
  ReviewRepository,
  ReviewScope,
  ReviewTally,
  ReviewVerdict,
  ScoreDecision,
  Scorer,
  SentimentLabel,
  SessionUser,
  ThreadRecord,
} from "../domain/ports.js";
import { scoreDecision } from "../domain/schemas.js";
import { canTransition } from "../domain/status.js";

export const pageSize = 20;
export const reviewPageSize = 10;
export const resendBatchSize = 50;
/** Fewer published reviews than this get the few-reviews note (SPEC.md section 4). */
export const fewReviewsBelow = 5;
export const trendWeeks = 8;
const weekMs = 7 * 86_400_000;
const mismatchReason = "rating_text_mismatch";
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

/** What anyone sees of a review. Neither the hold reason, nor the buyer id, nor the probability leaves the service. */
export interface ReviewView {
  id: string;
  listingId: string;
  authorName: string;
  stars: number;
  body: string;
  sentimentLabel: SentimentLabel | null;
  status: ItemStatus;
  createdAt: string;
}

export interface ReviewPageView {
  items: ReviewView[];
  page: number;
  pageSize: number;
  total: number;
}

/** The share and the average are absent when there is no published review. */
export interface ReviewSummary {
  count: number;
  averageStars?: number;
  positive: number;
  mixed: number;
  negative: number;
  positiveShare?: number;
  fewReviews: boolean;
}

export interface TrendWeek {
  /** The Monday of the week, UTC, as YYYY-MM-DD. */
  weekStart: string;
  count: number;
  positiveShare?: number;
}

export interface SentimentTrend {
  weeks: TrendWeek[];
}

export interface Eligibility {
  eligible: boolean;
  reason: "ok" | "no_order" | "already_reviewed";
}

export interface CreateReviewInput {
  listingId: string;
  stars: number;
  body: string;
}

function toReviewView(row: ReviewRecord): ReviewView {
  return { id: row.id, listingId: row.listingId, authorName: row.authorName, stars: row.stars, body: row.body, sentimentLabel: row.sentimentLabel, status: row.status, createdAt: row.createdAt.toISOString() };
}

function summaryOf(tally: ReviewTally): ReviewSummary {
  const { count } = tally;
  return {
    count,
    ...(count === 0 ? {} : { averageStars: Math.round((tally.starsTotal / count) * 10) / 10 }),
    positive: tally.positive,
    mixed: tally.mixed,
    negative: tally.negative,
    ...(count === 0 ? {} : { positiveShare: tally.positive / count }),
    fewReviews: count < fewReviewsBelow,
  };
}

/** Midnight UTC of the Monday of the week that holds the time. */
function mondayOf(time: Date): Date {
  const day = new Date(Date.UTC(time.getUTCFullYear(), time.getUTCMonth(), time.getUTCDate()));
  return new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86_400_000);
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

/** The business rules of messages and reviews. It knows no HTTP and no SQL. */
export class CommunityService {
  private readonly messages: MessageRepository;
  private readonly reviews: ReviewRepository;
  private readonly orders: OrdersClient;
  private readonly identity: IdentityClient;
  private readonly catalog: CatalogClient;
  private readonly scorer: Scorer;
  private readonly moderation: ModerationClient;
  private readonly now: () => Date;
  private readonly warn: (code: string) => void;

  constructor(deps: { messages: MessageRepository; reviews: ReviewRepository; identity: IdentityClient; catalog: CatalogClient; orders: OrdersClient; scorer: Scorer; moderation: ModerationClient; now: () => Date; warn?: (code: string) => void }) {
    this.messages = deps.messages;
    this.reviews = deps.reviews;
    this.orders = deps.orders;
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
    // Moderation made this decision, so it knows the message. Without the flag the resend would send a rejected message again.
    const known = (await this.messages.markQueued(changed.id, changed.status)) ?? changed;
    return { id: known.id, status: known.status, holdReason: known.holdReason };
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
    await this.resendReviews(trustDown);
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

  /**
   * Reviews and their moderation items. The same rules as for messages: a review still pending after 60 seconds is
   * scored first, a review held with trust_unavailable is scored again, and a review that trust cannot score is left
   * as it is. `trustDown` is true when trust already failed in this run, so one outage costs one call per run.
   */
  private async resendReviews(trustDownBefore: boolean): Promise<void> {
    let trustDown = trustDownBefore;
    const cutoff = new Date(this.now().getTime() - stalePendingMs);
    for (const row of await this.reviews.listStalePending(cutoff, resendBatchSize)) {
      if (trustDown) break;
      const verdict = await this.decideReview(row);
      if (verdict.holdReason === trustUnavailable) trustDown = true;
      const current = await this.reviews.settle(row.id, "pending", verdict);
      if (current !== null) await this.enqueueReview(current);
    }
    for (const row of await this.reviews.listUnqueued(resendBatchSize)) {
      let current: ReviewRecord | null = row;
      if (row.status === "held" && row.holdReason === trustUnavailable) {
        if (trustDown) continue;
        const verdict = await this.decideReview(row);
        if (verdict.status === "held" && verdict.holdReason === trustUnavailable) {
          trustDown = true;
          continue;
        }
        current = await this.reviews.settle(row.id, "held", verdict);
      }
      if (current !== null) await this.enqueueReview(current);
    }
  }

  /**
   * Saves a review of a listing and scores it. Orders must say the buyer has a confirmed order (E_UPSTREAM when it
   * cannot, E_FORBIDDEN when there is none), and the listing must be published and not the buyer's own. A second
   * review of the same listing is E_CONFLICT. Nothing is saved when a rule refuses the review. A published review
   * whose stars and text disagree is sent to moderation at low priority and stays published (D-34).
   */
  async createReview(session: SessionUser, input: CreateReviewInput): Promise<ReviewView> {
    if (!(await this.orders.eligible(session.userId, input.listingId))) throw new AppError("E_FORBIDDEN");
    const listing = await this.catalog.listing(input.listingId);
    if (listing === null || listing.status !== "published" || listing.sellerId === session.userId) throw new AppError("E_FORBIDDEN");
    const saved = await this.reviews.insertPending({
      id: randomUUID(),
      listingId: listing.id,
      sellerId: listing.sellerId,
      buyerId: session.userId,
      authorName: session.displayName,
      stars: input.stars,
      body: input.body,
      createdAt: this.now(),
    });
    if (saved === null) throw new AppError("E_CONFLICT");
    const done = await this.reviews.settle(saved.id, "pending", await this.decideReview(saved));
    if (done === null) throw new AppError("E_CONFLICT");
    return toReviewView((await this.enqueueReview(done)) ?? done);
  }

  /** Whether the user may review the listing now. Orders must answer (E_UPSTREAM otherwise). */
  async eligibility(session: SessionUser, listingId: string): Promise<Eligibility> {
    if (!(await this.orders.eligible(session.userId, listingId))) return { eligible: false, reason: "no_order" };
    if (await this.reviews.hasReview(listingId, session.userId)) return { eligible: false, reason: "already_reviewed" };
    return { eligible: true, reason: "ok" };
  }

  /** Published reviews of a listing, newest first. A negative label never hides one (F-COM-05 R2). */
  async listReviews(listingId: string, page: number): Promise<ReviewPageView> {
    const rows = await this.reviews.listPublished(listingId, page, reviewPageSize);
    return { items: rows.items.map(toReviewView), page, pageSize: reviewPageSize, total: rows.total };
  }

  summaryOfListing(listingId: string): Promise<ReviewSummary> {
    return this.summary({ listingId });
  }

  summaryOfSeller(sellerId: string): Promise<ReviewSummary> {
    return this.summary({ sellerId });
  }

  private async summary(scope: ReviewScope): Promise<ReviewSummary> {
    return summaryOf(await this.reviews.tally(scope));
  }

  /** The last 8 weeks of published reviews of the seller, oldest first, weeks starting on Monday (UTC). Only the seller may read it. */
  async trend(session: SessionUser, sellerId: string): Promise<SentimentTrend> {
    if (session.role !== "seller" || session.userId !== sellerId) throw new AppError("E_FORBIDDEN");
    const first = mondayOf(this.now()).getTime() - (trendWeeks - 1) * weekMs;
    const rows = await this.reviews.publishedSince(sellerId, new Date(first));
    const weeks: TrendWeek[] = [];
    for (let index = 0; index < trendWeeks; index += 1) {
      const start = first + index * weekMs;
      const inWeek = rows.filter((row) => row.createdAt.getTime() >= start && row.createdAt.getTime() < start + weekMs);
      const positive = inWeek.filter((row) => row.sentimentLabel === "positive").length;
      weeks.push({ weekStart: new Date(start).toISOString().slice(0, 10), count: inWeek.length, ...(inWeek.length === 0 ? {} : { positiveShare: positive / inWeek.length }) });
    }
    return { weeks };
  }

  /** Moderation sets published or blocked on an existing review. The same change twice is success and writes nothing. */
  async setReviewStatus(id: string, status: "published" | "blocked"): Promise<{ id: string; status: ItemStatus; holdReason: string | null }> {
    const row = await this.reviews.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    if (row.status === status) return { id: row.id, status: row.status, holdReason: row.holdReason };
    if (!canTransition(row.status, status)) throw new AppError("E_CONFLICT");
    const reason = status === "published" ? null : row.holdReason;
    const changed = await this.reviews.transition(row.id, row.status, status, reason);
    if (changed === null) throw new AppError("E_CONFLICT");
    return { id: changed.id, status: changed.status, holdReason: changed.holdReason };
  }

  /**
   * Sends a held or blocked review, or a published one with disagreement (low priority), to moderation and marks it
   * queued. When moderation does not take it the review keeps its status, not queued, and `resendDue` tries again.
   * Never throws.
   */
  private async enqueueReview(row: ReviewRecord): Promise<ReviewRecord | null> {
    if (row.queued) return null;
    const published = row.status === "published";
    if (published ? !row.disagreement : row.status !== "held" && row.status !== "blocked") return null;
    // Trust has not decided yet. The review waits for the next resend, which scores it again first.
    if (row.holdReason === trustUnavailable) return null;
    try {
      await this.moderation.submit({
        sourceType: "review",
        sourceId: row.id,
        text: row.body.slice(0, queueTextLimit),
        status: row.status === "published" ? "published" : row.status === "blocked" ? "blocked" : "held",
        reason: published ? mismatchReason : (row.holdReason ?? "none"),
        priority: published ? "low" : "normal",
      });
      return await this.reviews.markQueued(row.id, row.status);
    } catch {
      this.warn("moderation_unavailable"); // a code only, never the review text
      return null;
    }
  }

  /** Asks the scorer with the stars and keeps the review held, without a label, when it fails (NF-ZT-05). */
  private async decideReview(row: ReviewRecord): Promise<ReviewVerdict> {
    try {
      const parsed = scoreDecision.safeParse(await this.scorer.score({ context: "review", text: row.body, stars: row.stars }));
      if (parsed.success) {
        const { status, holdReason, sentiment, disagreement } = parsed.data;
        return { status, holdReason, sentiment: sentiment ?? null, disagreement: disagreement === true };
      }
    } catch {
      // The scorer is unavailable. The review stays held and nobody sees it.
    }
    return { status: "held", holdReason: trustUnavailable, sentiment: null, disagreement: false };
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
