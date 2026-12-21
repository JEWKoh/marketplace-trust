import type pg from "pg";
import {
  itemStatuses,
  sentimentLabels,
  type ItemStatus,
  type NewReview,
  type Page,
  type ReviewRecord,
  type ReviewRepository,
  type ReviewScope,
  type ReviewTally,
  type ReviewVerdict,
  type SentimentLabel,
} from "../domain/ports.js";

interface ReviewRow {
  id: string;
  listing_id: string;
  seller_id: string;
  buyer_id: string;
  author_name: string;
  stars: number;
  body: string;
  sentiment_label: string | null;
  p_positive: number | null;
  disagreement: boolean;
  status: string;
  hold_reason: string | null;
  queued: boolean;
  created_at: Date;
}

function toStatus(value: string): ItemStatus {
  const found = itemStatuses.find((status) => status === value);
  if (found === undefined) throw new Error("A review row has an unknown status");
  return found;
}

function toLabel(value: string | null): SentimentLabel | null {
  if (value === null) return null;
  const found = sentimentLabels.find((label) => label === value);
  if (found === undefined) throw new Error("A review row has an unknown sentiment label");
  return found;
}

function toRecord(row: ReviewRow): ReviewRecord {
  return {
    id: row.id,
    listingId: row.listing_id,
    sellerId: row.seller_id,
    buyerId: row.buyer_id,
    authorName: row.author_name,
    stars: row.stars,
    body: row.body,
    sentimentLabel: toLabel(row.sentiment_label),
    pPositive: row.p_positive,
    disagreement: row.disagreement,
    status: toStatus(row.status),
    holdReason: row.hold_reason,
    queued: row.queued,
    createdAt: new Date(row.created_at),
  };
}

const tallyListingSql = `
  SELECT count(*)::integer AS count, COALESCE(sum(stars), 0)::integer AS stars_total,
    (count(*) FILTER (WHERE sentiment_label = 'positive'))::integer AS positive,
    (count(*) FILTER (WHERE sentiment_label = 'mixed'))::integer AS mixed,
    (count(*) FILTER (WHERE sentiment_label = 'negative'))::integer AS negative
  FROM product_reviews WHERE status = 'published' AND listing_id = $1`;

const tallySellerSql = `
  SELECT count(*)::integer AS count, COALESCE(sum(stars), 0)::integer AS stars_total,
    (count(*) FILTER (WHERE sentiment_label = 'positive'))::integer AS positive,
    (count(*) FILTER (WHERE sentiment_label = 'mixed'))::integer AS mixed,
    (count(*) FILTER (WHERE sentiment_label = 'negative'))::integer AS negative
  FROM product_reviews WHERE status = 'published' AND seller_id = $1`;

interface TallyRow {
  count: number;
  stars_total: number;
  positive: number;
  mixed: number;
  negative: number;
}

/** The product_reviews table in the community schema. Every statement uses placeholders (NF-SEC-02). */
export class PgReviewRepository implements ReviewRepository {
  constructor(private readonly pool: pg.Pool) {}

  async insertPending(input: NewReview): Promise<ReviewRecord | null> {
    const result = await this.pool.query<ReviewRow>(
      `INSERT INTO product_reviews (id, listing_id, seller_id, buyer_id, author_name, stars, body, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $8)
       ON CONFLICT ON CONSTRAINT product_reviews_one_per_buyer DO NOTHING
       RETURNING id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at`,
      [input.id, input.listingId, input.sellerId, input.buyerId, input.authorName, input.stars, input.body, input.createdAt],
    );
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }

  async findById(id: string): Promise<ReviewRecord | null> {
    const result = await this.pool.query<ReviewRow>(
      "SELECT id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at FROM product_reviews WHERE id = $1",
      [id],
    );
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }

  async hasReview(listingId: string, buyerId: string): Promise<boolean> {
    const result = await this.pool.query("SELECT 1 FROM product_reviews WHERE listing_id = $1 AND buyer_id = $2 LIMIT 1", [listingId, buyerId]);
    return (result.rowCount ?? 0) > 0;
  }

  async settle(id: string, from: ItemStatus, verdict: ReviewVerdict): Promise<ReviewRecord | null> {
    const result = await this.pool.query<ReviewRow>(
      `UPDATE product_reviews SET status = $3, hold_reason = $4, sentiment_label = $5, p_positive = $6, disagreement = $7, queued = false, updated_at = now()
       WHERE id = $1 AND status = $2
       RETURNING id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at`,
      [id, from, verdict.status, verdict.holdReason, verdict.sentiment?.label ?? null, verdict.sentiment?.pPositive ?? null, verdict.disagreement],
    );
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<ReviewRecord | null> {
    const result = await this.pool.query<ReviewRow>(
      `UPDATE product_reviews SET status = $3, hold_reason = $4, queued = true, updated_at = now()
       WHERE id = $1 AND status = $2
       RETURNING id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at`,
      [id, from, to, holdReason],
    );
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }

  async listPublished(listingId: string, page: number, pageSize: number): Promise<Page<ReviewRecord>> {
    const count = await this.pool.query<{ total: number }>("SELECT count(*)::integer AS total FROM product_reviews WHERE listing_id = $1 AND status = 'published'", [listingId]);
    const rows = await this.pool.query<ReviewRow>(
      `SELECT id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at FROM product_reviews
       WHERE listing_id = $1 AND status = 'published' ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
      [listingId, pageSize, (page - 1) * pageSize],
    );
    return { items: rows.rows.map(toRecord), total: count.rows[0]?.total ?? 0 };
  }

  async tally(scope: ReviewScope): Promise<ReviewTally> {
    const result = "listingId" in scope ? await this.pool.query<TallyRow>(tallyListingSql, [scope.listingId]) : await this.pool.query<TallyRow>(tallySellerSql, [scope.sellerId]);
    const row = result.rows[0];
    if (row === undefined) return { count: 0, starsTotal: 0, positive: 0, mixed: 0, negative: 0 };
    return { count: row.count, starsTotal: row.stars_total, positive: row.positive, mixed: row.mixed, negative: row.negative };
  }

  async publishedSince(sellerId: string, since: Date): Promise<{ createdAt: Date; sentimentLabel: SentimentLabel | null }[]> {
    const result = await this.pool.query<{ created_at: Date; sentiment_label: string | null }>(
      "SELECT created_at, sentiment_label FROM product_reviews WHERE seller_id = $1 AND status = 'published' AND created_at >= $2 ORDER BY created_at ASC, id ASC",
      [sellerId, since],
    );
    return result.rows.map((row) => ({ createdAt: new Date(row.created_at), sentimentLabel: toLabel(row.sentiment_label) }));
  }

  async listUnqueued(limit: number): Promise<ReviewRecord[]> {
    const result = await this.pool.query<ReviewRow>(
      `SELECT id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at FROM product_reviews
       WHERE queued = false AND (status IN ('held', 'blocked') OR (status = 'published' AND disagreement)) ORDER BY created_at ASC, id ASC LIMIT $1`,
      [limit],
    );
    return result.rows.map(toRecord);
  }

  async listStalePending(before: Date, limit: number): Promise<ReviewRecord[]> {
    const result = await this.pool.query<ReviewRow>(
      `SELECT id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at FROM product_reviews
       WHERE status = 'pending' AND created_at < $1 ORDER BY created_at ASC, id ASC LIMIT $2`,
      [before, limit],
    );
    return result.rows.map(toRecord);
  }

  async markQueued(id: string, status: ItemStatus): Promise<ReviewRecord | null> {
    const result = await this.pool.query<ReviewRow>(
      `UPDATE product_reviews SET queued = true, updated_at = now()
       WHERE id = $1 AND status = $2 AND queued = false AND (status IN ('held', 'blocked') OR (status = 'published' AND disagreement))
       RETURNING id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, disagreement, status, hold_reason, queued, created_at`,
      [id, status],
    );
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }
}
