import type { AuditRecord, NewAudit, NewQueueItem, Page, QueueItemRecord, QueueRepository } from "../../src/domain/ports.js";

/** The queue in memory. It follows the same rules as the PostgreSQL repository and passes the same suite (T-COD-002). */
export class MemoryQueueRepository implements QueueRepository {
  readonly rows: QueueItemRecord[] = [];
  readonly audit: AuditRecord[] = [];
  failPing = false;
  /** When set, closing fails like a database that stops between the owner call and the transaction. */
  failClose = false;

  private copy(row: QueueItemRecord): QueueItemRecord {
    return { ...row, checks: { ...row.checks } };
  }

  async insertIfNew(input: NewQueueItem): Promise<{ item: QueueItemRecord; created: boolean }> {
    const same = this.rows.find((r) => r.sourceService === input.sourceService && r.sourceType === input.sourceType && r.sourceId === input.sourceId);
    if (same !== undefined) return { item: this.copy(same), created: false };
    const row: QueueItemRecord = { ...input, checks: { ...input.checks }, status: "open", decidedAt: null, decidedBy: null, note: null };
    this.rows.push(row);
    return { item: this.copy(row), created: true };
  }

  async findById(id: string): Promise<QueueItemRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    return row === undefined ? null : this.copy(row);
  }

  async listOpen(page: number, pageSize: number): Promise<Page<QueueItemRecord>> {
    const rank = (r: QueueItemRecord): number => (r.priority === "normal" ? 0 : 1);
    const open = this.rows
      .filter((r) => r.status === "open")
      .sort((a, b) => rank(a) - rank(b) || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
    return { items: open.slice((page - 1) * pageSize, page * pageSize).map((r) => this.copy(r)), total: open.length };
  }

  async close(id: string, closing: { status: "approved" | "rejected"; decidedAt: Date; decidedBy: string; note: string | null }, audit: NewAudit): Promise<QueueItemRecord | null> {
    if (this.failClose) throw new Error("connection lost at 127.0.0.1:5432 password=hunter2");
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== "open") return null;
    row.status = closing.status;
    row.decidedAt = closing.decidedAt;
    row.decidedBy = closing.decidedBy;
    row.note = closing.note;
    this.audit.push({ id: this.audit.length + 1, itemId: id, ...audit });
    return this.copy(row);
  }

  async listAudit(page: number, pageSize: number): Promise<Page<AuditRecord>> {
    const newest = [...this.audit].sort((a, b) => b.at.getTime() - a.at.getTime() || b.id - a.id);
    return { items: newest.slice((page - 1) * pageSize, page * pageSize).map((r) => ({ ...r })), total: newest.length };
  }

  async ping(): Promise<void> {
    if (this.failPing) throw new Error("connection refused at 127.0.0.1:5432 password=hunter2");
  }
}
