import type { ItemStatus, MessageRecord, MessageRepository, NewMessage, Page, ThreadRecord } from "../../src/domain/ports.js";

/** The fake of the message store. It follows the same rules as the PostgreSQL store (NF-COD-01). */
export class MemoryMessageRepository implements MessageRepository {
  readonly rows: MessageRecord[] = [];
  failPing = false;

  private copy(row: MessageRecord): MessageRecord {
    return { ...row };
  }

  async insertPending(input: NewMessage): Promise<MessageRecord> {
    if (this.rows.some((r) => r.id === input.id)) throw new Error("duplicate message id");
    const row: MessageRecord = { ...input, status: "pending", holdReason: null, queued: false };
    this.rows.push(row);
    return this.copy(row);
  }

  async findById(id: string): Promise<MessageRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    return row ? this.copy(row) : null;
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<MessageRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== from) return null;
    row.status = to;
    row.holdReason = holdReason;
    row.queued = false;
    return this.copy(row);
  }

  async hasThread(listingId: string, buyerId: string): Promise<boolean> {
    return this.rows.some((r) => r.listingId === listingId && r.buyerId === buyerId && r.status === "published");
  }

  /** A message is visible to a participant when it is published or when the participant sent it. */
  private visible(viewerId: string): MessageRecord[] {
    return this.rows.filter((r) => (r.buyerId === viewerId || r.sellerId === viewerId) && (r.status === "published" || r.senderId === viewerId));
  }

  private oldestFirst(rows: MessageRecord[]): MessageRecord[] {
    return [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));
  }

  async listThread(listingId: string, buyerId: string, viewerId: string, page: number, pageSize: number): Promise<Page<MessageRecord>> {
    const rows = this.oldestFirst(this.visible(viewerId).filter((r) => r.listingId === listingId && r.buyerId === buyerId));
    return { items: rows.slice((page - 1) * pageSize, page * pageSize).map((r) => this.copy(r)), total: rows.length };
  }

  async listInbox(userId: string, page: number, pageSize: number): Promise<Page<ThreadRecord>> {
    const threads = new Map<string, ThreadRecord>();
    for (const row of this.oldestFirst(this.visible(userId))) {
      threads.set(`${row.listingId}/${row.buyerId}`, { listingId: row.listingId, sellerId: row.sellerId, buyerId: row.buyerId, lastMessage: this.copy(row) });
    }
    const sorted = [...threads.values()].sort((a, b) => b.lastMessage.createdAt.getTime() - a.lastMessage.createdAt.getTime() || (a.lastMessage.id < b.lastMessage.id ? 1 : -1));
    return { items: sorted.slice((page - 1) * pageSize, page * pageSize), total: sorted.length };
  }

  async listUnqueued(limit: number): Promise<MessageRecord[]> {
    return this.oldestFirst(this.rows.filter((r) => (r.status === "held" || r.status === "blocked") && !r.queued))
      .slice(0, limit)
      .map((r) => this.copy(r));
  }

  async listStalePending(before: Date, limit: number): Promise<MessageRecord[]> {
    return this.oldestFirst(this.rows.filter((r) => r.status === "pending" && r.createdAt.getTime() < before.getTime()))
      .slice(0, limit)
      .map((r) => this.copy(r));
  }

  async markQueued(id: string, status: ItemStatus): Promise<MessageRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== status || (status !== "held" && status !== "blocked") || row.queued) return null;
    row.queued = true;
    return this.copy(row);
  }

  async ping(): Promise<void> {
    if (this.failPing) throw new Error("connection refused at 127.0.0.1:5432 password=hunter2");
  }
}
