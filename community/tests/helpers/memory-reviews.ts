import type { ItemStatus, NewReview, Page, ReviewRecord, ReviewRepository, ReviewScope, ReviewTally, ReviewVerdict, SentimentLabel } from "../../src/domain/ports.js";

/** The fake of the review store. It follows the same rules as the PostgreSQL store (NF-COD-01). */
export class MemoryReviewRepository implements ReviewRepository {
  readonly rows: ReviewRecord[] = [];

  private copy(row: ReviewRecord): ReviewRecord {
    return { ...row };
  }

  private newestFirst(rows: ReviewRecord[]): ReviewRecord[] {
    return [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1));
  }

  private oldestFirst(rows: ReviewRecord[]): ReviewRecord[] {
    return [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));
  }

  /** Moderation needs this item: held and blocked ones, and a published one whose stars and text disagree. */
  private needsModeration(row: ReviewRecord): boolean {
    return row.status === "held" || row.status === "blocked" || (row.status === "published" && row.disagreement);
  }

  async insertPending(input: NewReview): Promise<ReviewRecord | null> {
    if (this.rows.some((r) => r.listingId === input.listingId && r.buyerId === input.buyerId)) return null;
    if (this.rows.some((r) => r.id === input.id)) throw new Error("duplicate review id");
    const row: ReviewRecord = { ...input, sentimentLabel: null, pPositive: null, disagreement: false, status: "pending", holdReason: null, queued: false };
    this.rows.push(row);
    return this.copy(row);
  }

  async findById(id: string): Promise<ReviewRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    return row ? this.copy(row) : null;
  }

  async hasReview(listingId: string, buyerId: string): Promise<boolean> {
    return this.rows.some((r) => r.listingId === listingId && r.buyerId === buyerId);
  }

  async settle(id: string, from: ItemStatus, verdict: ReviewVerdict): Promise<ReviewRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== from) return null;
    row.status = verdict.status;
    row.holdReason = verdict.holdReason;
    row.sentimentLabel = verdict.sentiment?.label ?? null;
    row.pPositive = verdict.sentiment?.pPositive ?? null;
    row.disagreement = verdict.disagreement;
    row.queued = false;
    return this.copy(row);
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<ReviewRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== from) return null;
    row.status = to;
    row.holdReason = holdReason;
    row.queued = true; // moderation made the change, so it knows the item
    return this.copy(row);
  }

  async listPublished(listingId: string, page: number, pageSize: number): Promise<Page<ReviewRecord>> {
    const rows = this.newestFirst(this.rows.filter((r) => r.listingId === listingId && r.status === "published"));
    return { items: rows.slice((page - 1) * pageSize, page * pageSize).map((r) => this.copy(r)), total: rows.length };
  }

  async tally(scope: ReviewScope): Promise<ReviewTally> {
    const rows = this.rows.filter((r) => r.status === "published" && ("listingId" in scope ? r.listingId === scope.listingId : r.sellerId === scope.sellerId));
    const labelled = (label: SentimentLabel): number => rows.filter((r) => r.sentimentLabel === label).length;
    return { count: rows.length, starsTotal: rows.reduce((sum, r) => sum + r.stars, 0), positive: labelled("positive"), mixed: labelled("mixed"), negative: labelled("negative") };
  }

  async publishedSince(sellerId: string, since: Date): Promise<{ createdAt: Date; sentimentLabel: SentimentLabel | null }[]> {
    return this.rows.filter((r) => r.status === "published" && r.sellerId === sellerId && r.createdAt.getTime() >= since.getTime()).map((r) => ({ createdAt: new Date(r.createdAt), sentimentLabel: r.sentimentLabel }));
  }

  async listUnqueued(limit: number): Promise<ReviewRecord[]> {
    return this.oldestFirst(this.rows.filter((r) => this.needsModeration(r) && !r.queued))
      .slice(0, limit)
      .map((r) => this.copy(r));
  }

  async listStalePending(before: Date, limit: number): Promise<ReviewRecord[]> {
    return this.oldestFirst(this.rows.filter((r) => r.status === "pending" && r.createdAt.getTime() < before.getTime()))
      .slice(0, limit)
      .map((r) => this.copy(r));
  }

  async markQueued(id: string, status: ItemStatus): Promise<ReviewRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== status || !this.needsModeration(row) || row.queued) return null;
    row.queued = true;
    return this.copy(row);
  }
}
