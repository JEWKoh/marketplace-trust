import type pg from "pg";
import { itemStatuses, type Address, type ItemStatus, type NewOrder, type OrderLineRecord, type OrderRecord, type OrderRepository, type Page, type SeedOrder, type SellerOrderRecord } from "../domain/ports.js";

interface OrderRow {
  id: string;
  order_number: string;
  buyer_id: string;
  buyer_name: string;
  total_cents: number;
  ship_name: string;
  ship_line1: string;
  ship_city: string;
  ship_postcode: string;
  ship_country: string;
  status: string;
  hold_reason: string | null;
  fraud_score: number | null;
  queued: boolean;
  created_at: Date;
  updated_at: Date;
}

interface LineRow {
  order_id: string;
  listing_id: string;
  seller_id: string;
  title: string;
  unit_price_cents: number;
  quantity: number;
}

function toStatus(value: string): ItemStatus {
  const found = itemStatuses.find((status) => status === value);
  if (found === undefined) throw new Error("An order row has an unknown status");
  return found;
}

function toAddress(row: OrderRow): Address {
  return { name: row.ship_name, line1: row.ship_line1, city: row.ship_city, postcode: row.ship_postcode, country: row.ship_country };
}

function toLine(row: LineRow): OrderLineRecord {
  return { listingId: row.listing_id, sellerId: row.seller_id, title: row.title, unitPriceCents: row.unit_price_cents, quantity: row.quantity };
}

function toRecord(row: OrderRow, lines: OrderLineRecord[]): OrderRecord {
  return {
    id: row.id,
    orderNumber: Number(row.order_number),
    buyerId: row.buyer_id,
    buyerName: row.buyer_name,
    totalCents: row.total_cents,
    address: toAddress(row),
    status: toStatus(row.status),
    holdReason: row.hold_reason,
    fraudScore: row.fraud_score,
    queued: row.queued,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    lines,
  };
}

/** One order by id. Every statement here lists the same columns, so a row always maps with toRecord. */
const findSql = `
  SELECT o.id, o.order_number, o.buyer_id, o.buyer_name, o.total_cents, o.ship_name, o.ship_line1, o.ship_city, o.ship_postcode,
         o.ship_country, o.status, o.hold_reason, o.fraud_score, o.queued, o.created_at, o.updated_at
  FROM orders o WHERE o.id = $1`;

const buyerPageSql = `
  SELECT o.id, o.order_number, o.buyer_id, o.buyer_name, o.total_cents, o.ship_name, o.ship_line1, o.ship_city, o.ship_postcode,
         o.ship_country, o.status, o.hold_reason, o.fraud_score, o.queued, o.created_at, o.updated_at
  FROM orders o WHERE o.buyer_id = $1 ORDER BY o.created_at DESC, o.id DESC LIMIT $2 OFFSET $3`;

/** Held or blocked orders that moderation has not got yet. $1 is the batch size. */
const unqueuedSql = `
  SELECT o.id, o.order_number, o.buyer_id, o.buyer_name, o.total_cents, o.ship_name, o.ship_line1, o.ship_city, o.ship_postcode,
         o.ship_country, o.status, o.hold_reason, o.fraud_score, o.queued, o.created_at, o.updated_at
  FROM orders o WHERE o.queued = false AND o.status IN ('held', 'blocked') ORDER BY o.created_at, o.id LIMIT $1`;

/** Published orders with at least one line of the seller. $1 is the seller id. */
const sellerPageSql = `
  SELECT o.id, o.order_number, o.buyer_id, o.buyer_name, o.total_cents, o.ship_name, o.ship_line1, o.ship_city, o.ship_postcode,
         o.ship_country, o.status, o.hold_reason, o.fraud_score, o.queued, o.created_at, o.updated_at
  FROM orders o
  WHERE o.status = 'published' AND EXISTS (SELECT 1 FROM order_lines l WHERE l.order_id = o.id AND l.seller_id = $1)
  ORDER BY o.created_at DESC, o.id DESC LIMIT $2 OFFSET $3`;

const sellerCountSql = `
  SELECT count(*)::integer AS total FROM orders o
  WHERE o.status = 'published' AND EXISTS (SELECT 1 FROM order_lines l WHERE l.order_id = o.id AND l.seller_id = $1)`;

const linesSql = `
  SELECT order_id, listing_id, seller_id, title, unit_price_cents, quantity
  FROM order_lines WHERE order_id = ANY($1::uuid[]) AND ($2::text IS NULL OR seller_id = $2)
  ORDER BY order_id, position`;

/** The orders and order_lines tables in the orders schema. Every statement uses placeholders (NF-SEC-02). */
export class PgOrderRepository implements OrderRepository {
  constructor(private readonly pool: pg.Pool) {}

  private async linesOf(ids: string[], sellerId: string | null): Promise<Map<string, OrderLineRecord[]>> {
    const grouped = new Map<string, OrderLineRecord[]>();
    if (ids.length === 0) return grouped;
    const result = await this.pool.query<LineRow>(linesSql, [ids, sellerId]);
    for (const row of result.rows) grouped.set(row.order_id, [...(grouped.get(row.order_id) ?? []), toLine(row)]);
    return grouped;
  }

  async insertPending(input: NewOrder): Promise<OrderRecord> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await insertOrder(client, input, "pending");
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const saved = await this.findById(input.id);
    if (saved === null) throw new Error("A saved order could not be read");
    return saved;
  }

  async findById(id: string): Promise<OrderRecord | null> {
    const result = await this.pool.query<OrderRow>(findSql, [id]);
    const row = result.rows[0];
    if (row === undefined) return null;
    return toRecord(row, (await this.linesOf([row.id], null)).get(row.id) ?? []);
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null, fraudScore?: number): Promise<OrderRecord | null> {
    const result = await this.pool.query(
      "UPDATE orders SET status = $3, hold_reason = $4, fraud_score = COALESCE($5::real, fraud_score), queued = false, updated_at = now() WHERE id = $1 AND status = $2",
      [id, from, to, holdReason, fraudScore ?? null],
    );
    return result.rowCount === 0 ? null : this.findById(id);
  }

  async listUnqueued(limit: number): Promise<OrderRecord[]> {
    const rows = await this.pool.query<OrderRow>(unqueuedSql, [limit]);
    const lines = await this.linesOf(rows.rows.map((row) => row.id), null);
    return rows.rows.map((row) => toRecord(row, lines.get(row.id) ?? []));
  }

  async markQueued(id: string, status: ItemStatus): Promise<OrderRecord | null> {
    const result = await this.pool.query("UPDATE orders SET queued = true WHERE id = $1 AND status = $2 AND status IN ('held', 'blocked') AND queued = false", [id, status]);
    return result.rowCount === 0 ? null : this.findById(id);
  }

  async buyerActivity(buyerId: string, since: Date): Promise<{ ordersSince: number; lastCountry: string | null }> {
    const result = await this.pool.query<{ orders_since: number; last_country: string | null }>(
      `SELECT count(*) FILTER (WHERE created_at >= $2)::integer AS orders_since,
              (SELECT ship_country FROM orders WHERE buyer_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1) AS last_country
       FROM orders WHERE buyer_id = $1`,
      [buyerId, since],
    );
    const row = result.rows[0];
    return { ordersSince: row?.orders_since ?? 0, lastCountry: row?.last_country ?? null };
  }

  async listByBuyer(buyerId: string, page: number, pageSize: number): Promise<Page<OrderRecord>> {
    const count = await this.pool.query<{ total: number }>("SELECT count(*)::integer AS total FROM orders WHERE buyer_id = $1", [buyerId]);
    const rows = await this.pool.query<OrderRow>(buyerPageSql, [buyerId, pageSize, (page - 1) * pageSize]);
    const lines = await this.linesOf(rows.rows.map((row) => row.id), null);
    return { items: rows.rows.map((row) => toRecord(row, lines.get(row.id) ?? [])), total: count.rows[0]?.total ?? 0 };
  }

  async listSellerOrders(sellerId: string, page: number, pageSize: number): Promise<Page<SellerOrderRecord>> {
    const count = await this.pool.query<{ total: number }>(sellerCountSql, [sellerId]);
    const rows = await this.pool.query<OrderRow>(sellerPageSql, [sellerId, pageSize, (page - 1) * pageSize]);
    const lines = await this.linesOf(rows.rows.map((row) => row.id), sellerId);
    const items = rows.rows.map(
      (row): SellerOrderRecord => ({
        id: row.id,
        orderNumber: Number(row.order_number),
        buyerName: row.buyer_name,
        status: toStatus(row.status),
        createdAt: new Date(row.created_at),
        lines: lines.get(row.id) ?? [],
      }),
    );
    return { items, total: count.rows[0]?.total ?? 0 };
  }

  async hasConfirmedOrder(buyerId: string, listingId: string): Promise<boolean> {
    const result = await this.pool.query(
      `SELECT 1 FROM orders o JOIN order_lines l ON l.order_id = o.id
       WHERE o.buyer_id = $1 AND o.status = 'published' AND l.listing_id = $2 LIMIT 1`,
      [buyerId, listingId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async saveSeed(orders: SeedOrder[]): Promise<{ orders: number }> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      let added = 0;
      for (const order of orders) added += (await insertOrder(client, order, "published")) ? 1 : 0;
      await client.query("COMMIT");
      return { orders: added };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }
}

const insertOrderSql = `
  INSERT INTO orders (id, buyer_id, buyer_name, total_cents, ship_name, ship_line1, ship_city, ship_postcode, ship_country, status, created_at, updated_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11)`;

/** The seed leaves an order alone when its id exists, so a second run changes nothing. */
const insertSeedOrderSql = `
  INSERT INTO orders (id, buyer_id, buyer_name, total_cents, ship_name, ship_line1, ship_city, ship_postcode, ship_country, status, created_at, updated_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11) ON CONFLICT (id) DO NOTHING`;

/** Writes one order and its lines inside the caller's transaction. Returns false when the id already existed (seed only). */
async function insertOrder(client: pg.PoolClient, input: NewOrder, status: ItemStatus): Promise<boolean> {
  const result = await client.query(status === "published" ? insertSeedOrderSql : insertOrderSql, [
    input.id,
    input.buyerId,
    input.buyerName,
    input.totalCents,
    input.address.name,
    input.address.line1,
    input.address.city,
    input.address.postcode,
    input.address.country,
    status,
    input.createdAt,
  ]);
  if (result.rowCount === 0) return false;
  let position = 0;
  for (const line of input.lines) {
    position += 1;
    await client.query(
      "INSERT INTO order_lines (order_id, position, listing_id, seller_id, title, unit_price_cents, quantity) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [input.id, position, line.listingId, line.sellerId, line.title, line.unitPriceCents, line.quantity],
    );
  }
  return true;
}
