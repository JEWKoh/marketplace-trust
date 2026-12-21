import { randomUUID } from "node:crypto";
import { AppError } from "../domain/errors.js";
import { pictures } from "../domain/pictures.js";
import type { Category, IdentityClient, ItemStatus, ListingPatch, ListingRecord, ListingRepository, ModerationClient, Page, ScoreDecision, Scorer, SessionUser, Sort } from "../domain/ports.js";
import { scoreDecision } from "../domain/schemas.js";
import { canTransition } from "../domain/status.js";

export const listingPageSize = 12;
export const homeFeedSize = 8;
/** Most listings one resend run handles. The rest wait for the next run. */
export const resendBatchSize = 50;
const queueTextLimit = 2000;
const trustUnavailable = "trust_unavailable";

export interface ListingCard {
  id: string;
  title: string;
  priceCents: number;
  pictureKey: string;
  categorySlug: string;
  sellerId: string;
  sellerName: string;
  createdAt: string;
}

export interface ListingDetail extends ListingCard {
  description: string;
  categoryName: string;
  status: ItemStatus;
  holdReason: string | null;
  archived: boolean;
  updatedAt: string;
}

export interface ListingPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface SearchInput {
  q?: string | undefined;
  category?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  sort?: Sort | undefined;
  page?: number | undefined;
}

function toCard(row: ListingRecord): ListingCard {
  return {
    id: row.id,
    title: row.title,
    priceCents: row.priceCents,
    pictureKey: row.pictureKey,
    categorySlug: row.categorySlug,
    sellerId: row.sellerId,
    sellerName: row.sellerName,
    createdAt: row.createdAt.toISOString(),
  };
}

function toDetail(row: ListingRecord): ListingDetail {
  return {
    ...toCard(row),
    description: row.description,
    categoryName: row.categoryName,
    status: row.status,
    holdReason: row.holdReason,
    archived: row.archived,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function paged<T>(page: Page<ListingRecord>, number: number, size: number, map: (row: ListingRecord) => T): ListingPage<T> {
  return { items: page.items.map(map), page: number, pageSize: size, total: page.total };
}

/** Anyone may read a listing that is published and not archived. Everything else belongs to its owner. */
function isPublic(row: ListingRecord): boolean {
  return row.status === "published" && !row.archived;
}

/** The business rules of catalog. It knows no HTTP and no SQL. */
export class CatalogService {
  private readonly listings: ListingRepository;
  private readonly identity: IdentityClient;
  private readonly scorer: Scorer;
  private readonly moderation: ModerationClient;
  private readonly now: () => Date;
  private readonly warn: (code: string) => void;

  constructor(deps: { listings: ListingRepository; identity: IdentityClient; scorer: Scorer; moderation: ModerationClient; now: () => Date; warn?: (code: string) => void }) {
    this.listings = deps.listings;
    this.identity = deps.identity;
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

  async categories(): Promise<Category[]> {
    return this.listings.listCategories();
  }

  pictures(): { key: string; alt: string }[] {
    return pictures.map((picture) => ({ key: picture.key, alt: picture.alt }));
  }

  async home(): Promise<ListingPage<ListingCard>> {
    const result = await this.listings.searchPublished({ sort: "newest", page: 1, pageSize: homeFeedSize });
    return paged(result, 1, homeFeedSize, toCard);
  }

  async search(input: SearchInput): Promise<ListingPage<ListingCard>> {
    const page = input.page ?? 1;
    const text = input.q === undefined || input.q === "" ? undefined : input.q;
    const result = await this.listings.searchPublished({
      sort: input.sort ?? "newest",
      page,
      pageSize: listingPageSize,
      ...(text !== undefined ? { text } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.minPrice !== undefined ? { minPrice: input.minPrice } : {}),
      ...(input.maxPrice !== undefined ? { maxPrice: input.maxPrice } : {}),
    });
    return paged(result, page, listingPageSize, toCard);
  }

  /**
   * A published listing needs no session. Any other listing is shown to its owner only, so the cookie is
   * resolved at that point. A reader with no valid session gets E_NOT_FOUND. When identity is down the
   * answer is E_UPSTREAM, because the owner cannot be told apart from anyone else.
   */
  async detail(id: string, cookie: string | undefined): Promise<ListingDetail> {
    const row = await this.listings.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    if (isPublic(row)) return toDetail(row);
    if (cookie === undefined || cookie === "") throw new AppError("E_NOT_FOUND");
    let session: SessionUser;
    try {
      session = await this.resolveSession(cookie);
    } catch (error) {
      if (error instanceof AppError && error.code === "E_UNAUTHENTICATED") throw new AppError("E_NOT_FOUND");
      throw error;
    }
    if (session.userId !== row.sellerId) throw new AppError("E_NOT_FOUND");
    return toDetail(row);
  }

  async sellerListings(sellerId: string, page: number): Promise<ListingPage<ListingCard>> {
    return paged(await this.listings.listBySeller(sellerId, "public", page, listingPageSize), page, listingPageSize, toCard);
  }

  async ownListings(session: SessionUser, page: number): Promise<ListingPage<ListingDetail>> {
    requireSeller(session);
    return paged(await this.listings.listBySeller(session.userId, "own", page, listingPageSize), page, listingPageSize, toDetail);
  }

  /** Saves the listing as pending, scores it, then sets the final status. The seller is the session user. */
  async create(session: SessionUser, input: { title: string; description: string; priceCents: number; categorySlug: string; pictureKey: string }): Promise<ListingDetail> {
    requireSeller(session);
    await this.requireCategory(input.categorySlug);
    const saved = await this.listings.insertPending({
      id: randomUUID(),
      sellerId: session.userId,
      sellerName: session.displayName,
      ...input,
      createdAt: this.now(),
    });
    return toDetail(await this.scoreAndQueue(saved));
  }

  async update(session: SessionUser, id: string, patch: ListingPatch): Promise<ListingDetail> {
    requireSeller(session);
    const row = await this.ownedBy(session, id);
    // Only a published listing can be edited. Blocked and held leave only through moderation (SPEC.md section 5.5).
    if (row.status !== "published" || row.archived) throw new AppError("E_CONFLICT");
    if (patch.categorySlug !== undefined) await this.requireCategory(patch.categorySlug);
    const revised = await this.listings.revise(row.id, patch, "published");
    if (revised === null) throw new AppError("E_CONFLICT");
    return toDetail(await this.scoreAndQueue(revised));
  }

  /** Archiving is the seller's choice and is not a status. A repeat answers success. */
  async archive(session: SessionUser, id: string): Promise<ListingDetail> {
    requireSeller(session);
    const row = await this.ownedBy(session, id);
    const archived = await this.listings.archive(row.id);
    if (archived === null) throw new AppError("E_NOT_FOUND");
    return toDetail(archived);
  }

  /** Moderation sets published or blocked on an existing listing. The same change twice is success and writes nothing. */
  async setStatus(id: string, status: "published" | "blocked"): Promise<{ id: string; status: ItemStatus; holdReason: string | null }> {
    const row = await this.listings.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    if (row.status === status) return { id: row.id, status: row.status, holdReason: row.holdReason };
    if (!canTransition(row.status, status)) throw new AppError("E_CONFLICT");
    const reason = status === "published" ? null : row.holdReason;
    const changed = await this.listings.transition(row.id, row.status, status, reason);
    if (changed === null) throw new AppError("E_CONFLICT");
    // Moderation made this decision, so it knows the listing. Without the flag the resend would send a rejected listing again.
    const known = status === "blocked" ? ((await this.listings.markQueued(changed.id, changed.status)) ?? changed) : changed;
    return { id: known.id, status: known.status, holdReason: known.holdReason };
  }

  async internalListing(id: string): Promise<{ id: string; sellerId: string; title: string; priceCents: number; status: ItemStatus; pictureKey: string }> {
    const row = await this.listings.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    return { id: row.id, sellerId: row.sellerId, title: row.title, priceCents: row.priceCents, status: row.status, pictureKey: row.pictureKey };
  }

  private async requireCategory(slug: string): Promise<void> {
    const categories = await this.listings.listCategories();
    if (!categories.some((category) => category.slug === slug)) throw new AppError("E_VALIDATION");
  }

  /** E_NOT_FOUND when the caller cannot see the listing, E_FORBIDDEN when it is visible but not theirs (SPEC.md section 5.4). */
  private async ownedBy(session: SessionUser, id: string): Promise<ListingRecord> {
    const row = await this.listings.findById(id);
    if (row === null) throw new AppError("E_NOT_FOUND");
    if (row.sellerId === session.userId) return row;
    throw new AppError(isPublic(row) ? "E_FORBIDDEN" : "E_NOT_FOUND");
  }

  /** Scores the listing, sets the final status, and sends a held or blocked one to moderation. */
  private async scoreAndQueue(pending: ListingRecord): Promise<ListingRecord> {
    const done = await this.scoreAndSet(pending);
    return (await this.enqueue(done)) ?? done;
  }

  /**
   * Sends a held or blocked listing to moderation and marks it queued. When moderation does not take it the
   * listing stays held, not queued, and `resendDue` tries again. Never throws.
   */
  private async enqueue(row: ListingRecord): Promise<ListingRecord | null> {
    if (row.queued || (row.status !== "held" && row.status !== "blocked")) return null;
    // Trust has not decided yet. The listing waits for the next resend, which scores it again first.
    if (row.holdReason === trustUnavailable) return null;
    try {
      await this.moderation.submit({
        sourceType: "listing",
        sourceId: row.id,
        text: `${row.title}\n${row.description}`.slice(0, queueTextLimit),
        status: row.status,
        reason: row.holdReason ?? "none",
        priority: "normal",
      });
      return await this.listings.markQueued(row.id, row.status);
    } catch {
      this.warn("moderation_unavailable"); // a code only, never the listing text
      return null;
    }
  }

  /**
   * Runs every 60 seconds (queue-timer.ts). A listing held with trust_unavailable is scored again first. A
   * listing that trust still cannot score stays as it is and is not sent. Everything else that moderation
   * has not got yet is sent. After the first listing that trust cannot score, the run does not ask trust
   * again, so an outage cannot make one run last longer than its 60 second interval. The state is in the database, so a restart loses nothing (F-CAT-09 R3, R4).
   */
  async resendDue(): Promise<void> {
    let trustDown = false;
    for (const row of await this.listings.listUnqueued(resendBatchSize)) {
      let current: ListingRecord | null = row;
      if (row.status === "held" && row.holdReason === trustUnavailable) {
        if (trustDown) continue;
        const decision = await this.decide(row);
        if (decision.status === "held" && decision.holdReason === trustUnavailable) {
          trustDown = true;
          continue;
        }
        current = await this.listings.transition(row.id, "held", decision.status, decision.holdReason);
      }
      if (current !== null) await this.enqueue(current);
    }
  }

  /** Asks the scorer and keeps the item held when it fails or answers something that is not a decision (NF-ZT-05). */
  private async scoreAndSet(pending: ListingRecord): Promise<ListingRecord> {
    const decision = await this.decide(pending);
    const done = await this.listings.transition(pending.id, "pending", decision.status, decision.holdReason);
    if (done === null) throw new AppError("E_CONFLICT");
    return done;
  }

  private async decide(row: ListingRecord): Promise<ScoreDecision> {
    try {
      const parsed = scoreDecision.safeParse(await this.scorer.score({ title: row.title, description: row.description }));
      if (parsed.success) return parsed.data;
    } catch {
      // The scorer is unavailable. The listing stays held and is never shown.
    }
    return { status: "held", holdReason: "trust_unavailable" };
  }
}

function requireSeller(session: SessionUser): void {
  if (session.role !== "seller") throw new AppError("E_FORBIDDEN");
}
