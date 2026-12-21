import type pg from "pg";
import {
  ownerStatuses,
  priorities,
  queueStatuses,
  sourceServices,
  sourceTypes,
  type AuditRecord,
  type Decision,
  type NewAudit,
  type NewQueueItem,
  type Page,
  type QueueItemRecord,
  type QueueRepository,
} from "../domain/ports.js";

interface ItemRow {
  id: string;
  source_service: string;
  source_type: string;
  source_id: string;
  owner_status: string;
  priority: string;
  status: string;
  text_copy: string;
  checks: Record<string, number>;
  reason: string;
  created_at: Date;
  decided_at: Date | null;
  decided_by: string | null;
  note: string | null;
}

interface AuditRow {
  id: string;
  at: Date;
  actor_user_id: string;
  actor_name: string;
  action: string;
  item_id: string;
  decision: string;
  note: string | null;
  outcome: string;
}

function oneOf<T extends string>(list: readonly T[], value: string, what: string): T {
  const found = list.find((entry) => entry === value);
  if (found === undefined) throw new Error(`A row has an unknown ${what}`);
  return found;
}

function toItem(row: ItemRow): QueueItemRecord {
  return {
    id: row.id,
    sourceService: oneOf(sourceServices, row.source_service, "source service"),
    sourceType: oneOf(sourceTypes, row.source_type, "source type"),
    sourceId: row.source_id,
    ownerStatus: oneOf(ownerStatuses, row.owner_status, "owner status"),
    priority: oneOf(priorities, row.priority, "priority"),
    status: oneOf(queueStatuses, row.status, "status"),
    textCopy: row.text_copy,
    checks: row.checks,
    reason: row.reason,
    createdAt: new Date(row.created_at),
    decidedAt: row.decided_at === null ? null : new Date(row.decided_at),
    decidedBy: row.decided_by,
    note: row.note,
  };
}

function toAudit(row: AuditRow): AuditRecord {
  return {
    id: Number(row.id),
    at: new Date(row.at),
    actorUserId: row.actor_user_id,
    actorName: row.actor_name,
    action: row.action,
    itemId: row.item_id,
    decision: oneOf<Decision>(["approve", "reject"], row.decision, "decision"),
    note: row.note,
    outcome: row.outcome,
  };
}

/** The queue_items and audit_log tables in the moderation schema. Every statement uses placeholders (NF-SEC-02). */
export class PgQueueRepository implements QueueRepository {
  constructor(private readonly pool: pg.Pool) {}

  async insertIfNew(input: NewQueueItem): Promise<{ item: QueueItemRecord; created: boolean }> {
    const inserted = await this.pool.query<ItemRow>(
      `INSERT INTO queue_items (id, source_service, source_type, source_id, owner_status, priority, text_copy, checks, reason, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
       ON CONFLICT ON CONSTRAINT queue_items_one_per_source DO NOTHING
       RETURNING id, source_service, source_type, source_id, owner_status, priority, status, text_copy, checks, reason, created_at, decided_at, decided_by, note`,
      [input.id, input.sourceService, input.sourceType, input.sourceId, input.ownerStatus, input.priority, input.textCopy, JSON.stringify(input.checks), input.reason, input.createdAt],
    );
    const row = inserted.rows[0];
    if (row !== undefined) return { item: toItem(row), created: true };
    const existing = await this.pool.query<ItemRow>(`SELECT id, source_service, source_type, source_id, owner_status, priority, status, text_copy, checks, reason, created_at, decided_at, decided_by, note FROM queue_items WHERE source_service = $1 AND source_type = $2 AND source_id = $3`, [
      input.sourceService,
      input.sourceType,
      input.sourceId,
    ]);
    const found = existing.rows[0];
    if (found === undefined) throw new Error("The queue item vanished after a conflict");
    return { item: toItem(found), created: false };
  }

  async findById(id: string): Promise<QueueItemRecord | null> {
    const result = await this.pool.query<ItemRow>(`SELECT id, source_service, source_type, source_id, owner_status, priority, status, text_copy, checks, reason, created_at, decided_at, decided_by, note FROM queue_items WHERE id = $1`, [id]);
    const row = result.rows[0];
    return row === undefined ? null : toItem(row);
  }

  async listOpen(page: number, pageSize: number): Promise<Page<QueueItemRecord>> {
    const count = await this.pool.query<{ total: number }>("SELECT count(*)::integer AS total FROM queue_items WHERE status = 'open'");
    const rows = await this.pool.query<ItemRow>(
      `SELECT id, source_service, source_type, source_id, owner_status, priority, status, text_copy, checks, reason, created_at, decided_at, decided_by, note FROM queue_items WHERE status = 'open'
       ORDER BY (CASE priority WHEN 'normal' THEN 0 ELSE 1 END), created_at ASC, id ASC LIMIT $1 OFFSET $2`,
      [pageSize, (page - 1) * pageSize],
    );
    return { items: rows.rows.map(toItem), total: count.rows[0]?.total ?? 0 };
  }

  async close(
    id: string,
    closing: { status: "approved" | "rejected"; decidedAt: Date; decidedBy: string; note: string | null },
    audit: NewAudit,
  ): Promise<QueueItemRecord | null> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const updated = await client.query<ItemRow>(
        `UPDATE queue_items SET status = $2, decided_at = $3, decided_by = $4, note = $5 WHERE id = $1 AND status = 'open' RETURNING id, source_service, source_type, source_id, owner_status, priority, status, text_copy, checks, reason, created_at, decided_at, decided_by, note`,
        [id, closing.status, closing.decidedAt, closing.decidedBy, closing.note],
      );
      const row = updated.rows[0];
      if (row === undefined) {
        await client.query("ROLLBACK");
        return null;
      }
      await client.query(
        "INSERT INTO audit_log (at, actor_user_id, actor_name, action, item_id, decision, note, outcome) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [audit.at, audit.actorUserId, audit.actorName, audit.action, id, audit.decision, audit.note, audit.outcome],
      );
      await client.query("COMMIT");
      return toItem(row);
    } catch (error) {
      // A failed rollback must not hide the first error.
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async listAudit(page: number, pageSize: number): Promise<Page<AuditRecord>> {
    const count = await this.pool.query<{ total: number }>("SELECT count(*)::integer AS total FROM audit_log");
    const rows = await this.pool.query<AuditRow>(`SELECT id, at, actor_user_id, actor_name, action, item_id, decision, note, outcome FROM audit_log ORDER BY at DESC, id DESC LIMIT $1 OFFSET $2`, [pageSize, (page - 1) * pageSize]);
    return { items: rows.rows.map(toAudit), total: count.rows[0]?.total ?? 0 };
  }

  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }
}
