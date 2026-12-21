import type { ItemStatus, NewOrder, OrderRecord, OrderRepository, Page, SellerOrderRecord, SeedOrder } from "../../src/domain/ports.js";

/** The fake of the order store. It follows the same rules as the PostgreSQL store (NF-COD-01). */
export class MemoryOrderRepository implements OrderRepository {
  readonly rows: OrderRecord[] = [];
  failPing = false;
  private nextNumber = 1001;

  private add(input: NewOrder, status: ItemStatus): OrderRecord {
    const row: OrderRecord = {
      id: input.id,
      orderNumber: this.nextNumber,
      buyerId: input.buyerId,
      buyerName: input.buyerName,
      totalCents: input.totalCents,
      address: { ...input.address },
      status,
      holdReason: null,
      fraudScore: null,
      queued: false,
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
      lines: input.lines.map((line) => ({ ...line })),
    };
    this.nextNumber += 1;
    this.rows.push(row);
    return row;
  }

  private copy(row: OrderRecord): OrderRecord {
    return { ...row, address: { ...row.address }, lines: row.lines.map((line) => ({ ...line })) };
  }

  async insertPending(input: NewOrder): Promise<OrderRecord> {
    if (this.rows.some((r) => r.id === input.id)) throw new Error("duplicate order id");
    return this.copy(this.add(input, "pending"));
  }

  async findById(id: string): Promise<OrderRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    return row ? this.copy(row) : null;
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null, fraudScore?: number): Promise<OrderRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== from) return null;
    row.status = to;
    row.holdReason = holdReason;
    if (fraudScore !== undefined) row.fraudScore = fraudScore;
    row.queued = false;
    return this.copy(row);
  }

  async listUnqueued(limit: number): Promise<OrderRecord[]> {
    const due = this.rows.filter((r) => !r.queued && (r.status === "held" || r.status === "blocked"));
    return [...due].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1)).slice(0, limit).map((r) => this.copy(r));
  }

  async markQueued(id: string, status: ItemStatus): Promise<OrderRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== status || row.queued || (status !== "held" && status !== "blocked")) return null;
    row.queued = true;
    return this.copy(row);
  }

  async buyerActivity(buyerId: string, since: Date): Promise<{ ordersSince: number; lastCountry: string | null }> {
    const mine = this.rows.filter((r) => r.buyerId === buyerId);
    const latest = [...mine].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))[0];
    return { ordersSince: mine.filter((r) => r.createdAt.getTime() >= since.getTime()).length, lastCountry: latest ? latest.address.country : null };
  }

  private newestFirst(rows: OrderRecord[]): OrderRecord[] {
    return [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1));
  }

  async listByBuyer(buyerId: string, page: number, pageSize: number): Promise<Page<OrderRecord>> {
    const mine = this.newestFirst(this.rows.filter((r) => r.buyerId === buyerId));
    return { items: mine.slice((page - 1) * pageSize, page * pageSize).map((r) => this.copy(r)), total: mine.length };
  }

  async listSellerOrders(sellerId: string, page: number, pageSize: number): Promise<Page<SellerOrderRecord>> {
    const matching = this.newestFirst(this.rows.filter((r) => r.status === "published" && r.lines.some((l) => l.sellerId === sellerId)));
    const items = matching.slice((page - 1) * pageSize, page * pageSize).map(
      (r): SellerOrderRecord => ({
        id: r.id,
        orderNumber: r.orderNumber,
        buyerName: r.buyerName,
        status: r.status,
        createdAt: r.createdAt,
        lines: r.lines.filter((l) => l.sellerId === sellerId).map((l) => ({ ...l })),
      }),
    );
    return { items, total: matching.length };
  }

  async hasConfirmedOrder(buyerId: string, listingId: string): Promise<boolean> {
    return this.rows.some((r) => r.buyerId === buyerId && r.status === "published" && r.lines.some((l) => l.listingId === listingId));
  }

  async saveSeed(orders: SeedOrder[]): Promise<{ orders: number }> {
    let added = 0;
    for (const order of orders) {
      if (this.rows.some((r) => r.id === order.id)) continue;
      this.add(order, "published");
      added += 1;
    }
    return { orders: added };
  }

  async ping(): Promise<void> {
    if (this.failPing) throw new Error("connection refused at 127.0.0.1:5432 password=hunter2");
  }
}
