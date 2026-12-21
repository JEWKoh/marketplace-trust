import { randomUUID } from "node:crypto";
import { AppError } from "../domain/errors.js";
import type { Address, CatalogClient, IdentityClient, ItemStatus, ModerationClient, OrderLineRecord, OrderRecord, OrderRepository, Page, ScoreDecision, ScoreInput, Scorer, SellerOrderRecord, SessionUser } from "../domain/ports.js";
import { scoreDecision } from "../domain/schemas.js";
import { canTransition } from "../domain/status.js";

export const orderPageSize = 20;

/** The reason of an order that trust could not score. It is also the hold reason the buyer never sees. */
export const trustUnavailable = "trust_unavailable";
const resendBatchSize = 50;
const queueTextLimit = 2000;
const dayMs = 86_400_000;
const maxAccountAgeDays = 36_500;

export interface OrderLineView {
  listingId: string;
  sellerId: string;
  title: string;
  unitPriceCents: number;
  quantity: number;
}

/** What the buyer sees. The hold reason stays inside the service: the buyer sees the status in words only. */
export interface OrderView {
  id: string;
  orderNumber: number;
  status: ItemStatus;
  totalCents: number;
  address: Address;
  lines: OrderLineView[];
  createdAt: string;
}

export interface SellerOrderView {
  id: string;
  orderNumber: number;
  status: ItemStatus;
  buyerName: string;
  lines: { listingId: string; title: string; unitPriceCents: number; quantity: number }[];
  createdAt: string;
}

export interface OrderPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface PlaceOrderInput {
  lines: { listingId: string; quantity: number }[];
  address: Address;
}

function toView(row: OrderRecord): OrderView {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status: row.status,
    totalCents: row.totalCents,
    address: { ...row.address },
    lines: row.lines.map((line) => ({ listingId: line.listingId, sellerId: line.sellerId, title: line.title, unitPriceCents: line.unitPriceCents, quantity: line.quantity })),
    createdAt: row.createdAt.toISOString(),
  };
}

function toSellerView(row: SellerOrderRecord): SellerOrderView {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status: row.status,
    buyerName: row.buyerName,
    lines: row.lines.map((line) => ({ listingId: line.listingId, title: line.title, unitPriceCents: line.unitPriceCents, quantity: line.quantity })),
    createdAt: row.createdAt.toISOString(),
  };
}

function paged<T, U>(page: Page<T>, number: number, map: (row: T) => U): OrderPage<U> {
  return { items: page.items.map(map), page: number, pageSize: orderPageSize, total: page.total };
}

/** The business rules of orders. It knows no HTTP and no SQL. */
export class OrderService {
  private readonly orders: OrderRepository;
  private readonly identity: IdentityClient;
  private readonly catalog: CatalogClient;
  private readonly scorer: Scorer;
  private readonly moderation: ModerationClient;
  private readonly now: () => Date;
  private readonly warn: (code: string) => void;

  constructor(deps: { orders: OrderRepository; identity: IdentityClient; catalog: CatalogClient; scorer: Scorer; moderation: ModerationClient; now: () => Date; warn?: (code: string) => void }) {
    this.orders = deps.orders;
    this.identity = deps.identity;
    this.catalog = deps.catalog;
    this.scorer = deps.scorer;
    this.moderation = deps.moderation;
    this.now = deps.now;
    this.warn = deps.warn ?? (() => {});
  }

  /** Asks identity who the cookie belongs to. E_UNAUTHENTICATED when there is no session, E_UPSTREAM when identity fails. */
  resolveSession(cookie: string): Promise<SessionUser> {
    if (cookie === "") return Promise.reject(new AppError("E_UNAUTHENTICATED"));
    return this.identity.resolveSession(cookie);
  }

  /**
   * Reads every price from catalog, computes the total here, saves the order as pending, scores it with trust, sets
   * the final status and sends a held or blocked order to moderation. Nothing is saved unless catalog answered for every line (E_UPSTREAM), every listing is published
   * (E_VALIDATION) and none is the buyer's own (E_FORBIDDEN).
   */
  async place(session: SessionUser, input: PlaceOrderInput): Promise<OrderView> {
    // The lines are read in parallel, so ten lines cost one timeout at most and not ten.
    const answers = await Promise.all(input.lines.map(async (line) => ({ listing: await this.catalog.listing(line.listingId), quantity: line.quantity })));
    const lines: OrderLineRecord[] = [];
    for (const { listing, quantity } of answers) {
      // A listing that catalog does not know cannot be ordered: the same refusal as one that is not published.
      if (listing === null || listing.status !== "published") throw new AppError("E_VALIDATION");
      lines.push({ listingId: listing.id, sellerId: listing.sellerId, title: listing.title, unitPriceCents: listing.priceCents, quantity });
    }
    if (lines.some((line) => line.sellerId === session.userId)) throw new AppError("E_FORBIDDEN");
    const totalCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
    // The history is read before the order is saved, so the new order does not count itself.
    const placedAt = this.now();
    const activity = await this.orders.buyerActivity(session.userId, new Date(placedAt.getTime() - dayMs));
    const features: ScoreInput = {
      totalCents,
      itemCount: lines.length,
      maxQuantity: Math.max(...lines.map((line) => line.quantity)),
      accountAgeDays: accountAgeDays(session.createdAt, placedAt),
      ordersLast24h: Math.min(activity.ordersSince, 1000),
      hourUtc: placedAt.getUTCHours(),
      countryChanged: activity.lastCountry !== null && activity.lastCountry !== input.address.country ? 1 : 0,
    };
    const saved = await this.orders.insertPending({
      id: randomUUID(),
      buyerId: session.userId,
      buyerName: session.displayName,
      totalCents,
      address: { ...input.address },
      lines,
      createdAt: placedAt,
    });
    const done = await this.scoreAndSet(saved, features);
    return toView((await this.enqueue(done)) ?? done);
  }

  async list(session: SessionUser, page: number): Promise<OrderPage<OrderView>> {
    return paged(await this.orders.listByBuyer(session.userId, page, orderPageSize), page, toView);
  }

  /** Another buyer's order is E_NOT_FOUND, never E_FORBIDDEN, so its existence is not revealed (SPEC.md section 5.4). */
  async detail(session: SessionUser, id: string): Promise<OrderView> {
    const row = await this.orders.findById(id);
    if (row === null || row.buyerId !== session.userId) throw new AppError("E_NOT_FOUND");
    return toView(row);
  }

  /** Only confirmed orders reach a seller, and only the lines of the seller's own listings (NF-FS-01). */
  async sellerOrders(session: SessionUser, page: number): Promise<OrderPage<SellerOrderView>> {
    if (session.role !== "seller") throw new AppError("E_FORBIDDEN");
    return paged(await this.orders.listSellerOrders(session.userId, page, orderPageSize), page, toSellerView);
  }

  /** True only when the buyer has a confirmed (published) order with the listing. */
  async eligibility(buyerId: string, listingId: string): Promise<{ eligible: boolean }> {
    return { eligible: await this.orders.hasConfirmedOrder(buyerId, listingId) };
  }

  /** Moderation sets published or blocked on an existing order. The same change twice is success and writes nothing. */
  async setStatus(id: string, status: "published" | "blocked"): Promise<{ id: string; status: ItemStatus; holdReason: string | null }> {
    const row = await this.orders.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    if (row.status === status) return { id: row.id, status: row.status, holdReason: row.holdReason };
    if (!canTransition(row.status, status)) throw new AppError("E_CONFLICT");
    const reason = status === "published" ? null : row.holdReason;
    const changed = await this.orders.transition(row.id, row.status, status, reason);
    if (changed === null) throw new AppError("E_CONFLICT");
    // Moderation made this decision, so it knows the order. Without the flag the resend would send a rejected order again.
    const known = status === "blocked" ? ((await this.orders.markQueued(changed.id, changed.status)) ?? changed) : changed;
    return { id: known.id, status: known.status, holdReason: known.holdReason };
  }

  /**
   * Sends a held or blocked order to moderation and marks it queued. When moderation does not take it the order
   * stays held, not queued, and `resendDue` tries again. An order that trust could not score waits for the timer
   * and is sent then without a score. Never throws.
   */
  private async enqueue(row: OrderRecord, options: { unscored?: boolean } = {}): Promise<OrderRecord | null> {
    if (row.queued || (row.status !== "held" && row.status !== "blocked")) return null;
    if (row.holdReason === trustUnavailable && options.unscored !== true) return null;
    try {
      await this.moderation.submit({
        sourceType: "order",
        sourceId: row.id,
        text: queueText(row),
        status: row.status,
        reason: row.holdReason ?? "none",
        priority: "normal",
      });
      return await this.orders.markQueued(row.id, row.status);
    } catch {
      this.warn("moderation_unavailable"); // a code only, never the order data
      return null;
    }
  }

  /**
   * Runs every 60 seconds (queue-timer.ts). Every held or blocked order that moderation has not got yet is sent.
   * The state is in the database, so a restart loses nothing (F-ORD-06).
   */
  async resendDue(): Promise<void> {
    for (const row of await this.orders.listUnqueued(resendBatchSize)) await this.enqueue(row, { unscored: true });
  }

  /** Asks the scorer and keeps the order held when it fails or answers something that is not a decision (NF-ZT-05). */
  private async scoreAndSet(pending: OrderRecord, features: ScoreInput): Promise<OrderRecord> {
    const decision = await this.decide(features);
    const done = await this.orders.transition(pending.id, "pending", decision.status, decision.holdReason, decision.fraudScore);
    if (done === null) throw new AppError("E_CONFLICT");
    return done;
  }

  private async decide(features: ScoreInput): Promise<ScoreDecision> {
    try {
      const parsed = scoreDecision.safeParse(await this.scorer.score(features));
      if (parsed.success) return parsed.data;
    } catch {
      // The scorer is unavailable. The order stays held and is never shown to a seller.
    }
    return { status: "held", holdReason: trustUnavailable };
  }
}

/** Whole days since the account was created, between 0 and the cap of the trust contract. */
function accountAgeDays(createdAt: string, now: Date): number {
  const days = Math.floor((now.getTime() - Date.parse(createdAt)) / dayMs);
  return Number.isFinite(days) ? Math.min(Math.max(days, 0), maxAccountAgeDays) : 0;
}

/** The moderator's summary: total, item count and fraud score. No address, no name (design.md section 2.2). */
function queueText(row: OrderRecord): string {
  const count = row.lines.length;
  const score = row.fraudScore === null ? "unavailable" : row.fraudScore.toFixed(2);
  return `Order total ${(row.totalCents / 100).toFixed(2)}, ${count} ${count === 1 ? "item" : "items"}, fraud score ${score}`.slice(0, queueTextLimit);
}
