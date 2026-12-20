import type pg from "pg";
import { itemStatuses, type ItemStatus, type MessageRecord, type MessageRepository, type NewMessage, type Page, type ThreadRecord } from "../domain/ports.js";

interface MessageRow {
  id: string;
  listing_id: string;
  seller_id: string;
  buyer_id: string;
  sender_id: string;
  body: string;
  status: string;
  hold_reason: string | null;
  queued: boolean;
  created_at: Date;
}

function toStatus(value: string): ItemStatus {
  const found = itemStatuses.find((status) => status === value);
  if (found === undefined) throw new Error("A message row has an unknown status");
  return found;
}

function toRecord(row: MessageRow): MessageRecord {
  return {
    id: row.id,
    listingId: row.listing_id,
    sellerId: row.seller_id,
    buyerId: row.buyer_id,
    senderId: row.sender_id,
    body: row.body,
    status: toStatus(row.status),
    holdReason: row.hold_reason,
    queued: row.queued,
    createdAt: new Date(row.created_at),
  };
}

const threadSql = `
  SELECT id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at FROM messages
  WHERE listing_id = $1 AND buyer_id = $2 AND (buyer_id = $3 OR seller_id = $3) AND (status = 'published' OR sender_id = $3)
  ORDER BY created_at ASC, id ASC LIMIT $4 OFFSET $5`;

const threadCountSql = `
  SELECT count(*)::integer AS total FROM messages
  WHERE listing_id = $1 AND buyer_id = $2 AND (buyer_id = $3 OR seller_id = $3) AND (status = 'published' OR sender_id = $3)`;

/** One row per thread: the newest message the viewer ($1) may see. A message is visible to a participant when it is published or when the participant sent it. */
const inboxSql = `
  SELECT id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at FROM (
    SELECT DISTINCT ON (listing_id, buyer_id) id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at FROM messages
    WHERE (buyer_id = $1 OR seller_id = $1) AND (status = 'published' OR sender_id = $1)
    ORDER BY listing_id, buyer_id, created_at DESC, id DESC
  ) last
  ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`;

const inboxCountSql = `
  SELECT count(*)::integer AS total FROM (SELECT DISTINCT listing_id, buyer_id FROM messages WHERE (buyer_id = $1 OR seller_id = $1) AND (status = 'published' OR sender_id = $1)) threads`;

/** The messages table in the community schema. Every statement uses placeholders (NF-SEC-02). */
export class PgMessageRepository implements MessageRepository {
  constructor(private readonly pool: pg.Pool) {}

  async insertPending(input: NewMessage): Promise<MessageRecord> {
    const result = await this.pool.query<MessageRow>(
      `INSERT INTO messages (id, listing_id, seller_id, buyer_id, sender_id, body, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $7) RETURNING id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at`,
      [input.id, input.listingId, input.sellerId, input.buyerId, input.senderId, input.body, input.createdAt],
    );
    const row = result.rows[0];
    if (row === undefined) throw new Error("A saved message could not be read");
    return toRecord(row);
  }

  async findById(id: string): Promise<MessageRecord | null> {
    const result = await this.pool.query<MessageRow>(`SELECT id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at FROM messages WHERE id = $1`, [id]);
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<MessageRecord | null> {
    const result = await this.pool.query<MessageRow>(
      `UPDATE messages SET status = $3, hold_reason = $4, queued = false, updated_at = now() WHERE id = $1 AND status = $2 RETURNING id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at`,
      [id, from, to, holdReason],
    );
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }

  async hasThread(listingId: string, buyerId: string): Promise<boolean> {
    const result = await this.pool.query("SELECT 1 FROM messages WHERE listing_id = $1 AND buyer_id = $2 AND status = 'published' LIMIT 1", [listingId, buyerId]);
    return (result.rowCount ?? 0) > 0;
  }

  async listThread(listingId: string, buyerId: string, viewerId: string, page: number, pageSize: number): Promise<Page<MessageRecord>> {
    const count = await this.pool.query<{ total: number }>(threadCountSql, [listingId, buyerId, viewerId]);
    const rows = await this.pool.query<MessageRow>(threadSql, [listingId, buyerId, viewerId, pageSize, (page - 1) * pageSize]);
    return { items: rows.rows.map(toRecord), total: count.rows[0]?.total ?? 0 };
  }

  async listInbox(userId: string, page: number, pageSize: number): Promise<Page<ThreadRecord>> {
    const count = await this.pool.query<{ total: number }>(inboxCountSql, [userId]);
    const rows = await this.pool.query<MessageRow>(inboxSql, [userId, pageSize, (page - 1) * pageSize]);
    const items = rows.rows.map((row): ThreadRecord => ({ listingId: row.listing_id, sellerId: row.seller_id, buyerId: row.buyer_id, lastMessage: toRecord(row) }));
    return { items, total: count.rows[0]?.total ?? 0 };
  }

  async listUnqueued(limit: number): Promise<MessageRecord[]> {
    const result = await this.pool.query<MessageRow>(
      `SELECT id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at FROM messages WHERE status IN ('held', 'blocked') AND queued = false ORDER BY created_at ASC, id ASC LIMIT $1`,
      [limit],
    );
    return result.rows.map(toRecord);
  }

  async listStalePending(before: Date, limit: number): Promise<MessageRecord[]> {
    const result = await this.pool.query<MessageRow>(
      `SELECT id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at FROM messages WHERE status = 'pending' AND created_at < $1 ORDER BY created_at ASC, id ASC LIMIT $2`,
      [before, limit],
    );
    return result.rows.map(toRecord);
  }

  async markQueued(id: string, status: ItemStatus): Promise<MessageRecord | null> {
    const result = await this.pool.query<MessageRow>(
      `UPDATE messages SET queued = true, updated_at = now() WHERE id = $1 AND status = $2 AND status IN ('held', 'blocked') AND queued = false RETURNING id, listing_id, seller_id, buyer_id, sender_id, body, status, hold_reason, queued, created_at`,
      [id, status],
    );
    const row = result.rows[0];
    return row === undefined ? null : toRecord(row);
  }

  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }
}
