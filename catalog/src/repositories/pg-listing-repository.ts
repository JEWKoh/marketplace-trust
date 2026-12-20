import type pg from "pg";
import { itemStatuses, type Category, type ItemStatus, type ListingPatch, type ListingRecord, type ListingRepository, type NewListing, type Page, type SearchFilter, type SeedListing } from "../domain/ports.js";

interface ListingRow {
  id: string;
  seller_id: string;
  seller_name: string;
  title: string;
  description: string;
  price_cents: number;
  category_slug: string;
  category_name: string;
  picture_key: string;
  status: string;
  hold_reason: string | null;
  archived: boolean;
  queued: boolean;
  created_at: Date;
  updated_at: Date;
}

function toStatus(value: string): ItemStatus {
  const found = itemStatuses.find((status) => status === value);
  if (found === undefined) throw new Error("A listing row has an unknown status");
  return found;
}

function toRecord(row: ListingRow): ListingRecord {
  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerName: row.seller_name,
    title: row.title,
    description: row.description,
    priceCents: row.price_cents,
    categorySlug: row.category_slug,
    categoryName: row.category_name,
    pictureKey: row.picture_key,
    status: toStatus(row.status),
    holdReason: row.hold_reason,
    archived: row.archived,
    queued: row.queued,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

/** One listing with its category name, by id. */
const findSql = `
  SELECT l.id, l.seller_id, l.seller_name, l.title, l.description, l.price_cents, l.category_slug, c.name AS category_name,
         l.picture_key, l.status, l.hold_reason, l.archived, l.queued, l.created_at, l.updated_at
  FROM listings l JOIN categories c ON c.slug = l.category_slug
  WHERE l.id = $1`;

/** Held and blocked listings that moderation has not got yet. A fixed text, only the limit is a parameter. */
const unqueuedSql = `
  SELECT l.id, l.seller_id, l.seller_name, l.title, l.description, l.price_cents, l.category_slug, c.name AS category_name,
         l.picture_key, l.status, l.hold_reason, l.archived, l.queued, l.created_at, l.updated_at
  FROM listings l JOIN categories c ON c.slug = l.category_slug
  WHERE l.queued = false AND l.status IN ('held', 'blocked')
  ORDER BY l.updated_at ASC, l.id ASC
  LIMIT $1`;

/**
 * Published, not archived listings that match the filter. One statement: the CTE `matched` holds the filter,
 * `counted` the total, and the page is cut from `matched` in the order asked for. The sort name is compared
 * as a value, never put into the text (NF-SEC-02). When the page is empty the one row has a null id.
 */
const searchSql = `
  WITH matched AS (
    SELECT l.id, l.seller_id, l.seller_name, l.title, l.description, l.price_cents, l.category_slug, c.name AS category_name,
           l.picture_key, l.status, l.hold_reason, l.archived, l.queued, l.created_at, l.updated_at
    FROM listings l JOIN categories c ON c.slug = l.category_slug
    WHERE l.status = 'published' AND NOT l.archived
      AND ($1::text IS NULL OR strpos(lower(l.title), lower($1)) > 0 OR strpos(lower(l.description), lower($1)) > 0)
      AND ($2::text IS NULL OR l.category_slug = $2)
      AND ($3::integer IS NULL OR l.price_cents >= $3)
      AND ($4::integer IS NULL OR l.price_cents <= $4)
  ), counted AS (SELECT count(*)::integer AS total FROM matched)
  SELECT counted.total, page.*
  FROM counted
  LEFT JOIN (
    SELECT * FROM matched
    ORDER BY
      CASE WHEN $5::text = 'price_asc' THEN price_cents END ASC,
      CASE WHEN $5::text = 'price_desc' THEN price_cents END DESC,
      created_at DESC, id DESC
    LIMIT $6 OFFSET $7
  ) page ON true
  ORDER BY
    CASE WHEN $5::text = 'price_asc' THEN page.price_cents END ASC,
    CASE WHEN $5::text = 'price_desc' THEN page.price_cents END DESC,
    page.created_at DESC, page.id DESC`;

/** The listings of one seller, newest first. $2 is true for the public view and false for the owner's view. */
const sellerSql = `
  WITH matched AS (
    SELECT l.id, l.seller_id, l.seller_name, l.title, l.description, l.price_cents, l.category_slug, c.name AS category_name,
           l.picture_key, l.status, l.hold_reason, l.archived, l.queued, l.created_at, l.updated_at
    FROM listings l JOIN categories c ON c.slug = l.category_slug
    WHERE l.seller_id = $1 AND (NOT $2::boolean OR (l.status = 'published' AND NOT l.archived))
  ), counted AS (SELECT count(*)::integer AS total FROM matched)
  SELECT counted.total, page.*
  FROM counted
  LEFT JOIN (SELECT * FROM matched ORDER BY created_at DESC, id DESC LIMIT $3 OFFSET $4) page ON true
  ORDER BY page.created_at DESC, page.id DESC`;

type CountedRow = Partial<ListingRow> & { total: number };

function toPage(rows: CountedRow[]): Page<ListingRecord> {
  const total = rows[0]?.total ?? 0;
  const items = rows.filter((row): row is ListingRow & { total: number } => typeof row.id === "string").map(toRecord);
  return { items, total };
}

/** The categories and listings tables in the catalog schema. Every statement uses placeholders (NF-SEC-02). */
export class PgListingRepository implements ListingRepository {
  constructor(private readonly pool: pg.Pool) {}

  async listCategories(): Promise<Category[]> {
    const result = await this.pool.query<{ slug: string; name: string; sort_order: number }>("SELECT slug, name, sort_order FROM categories ORDER BY sort_order, slug");
    return result.rows.map((row) => ({ slug: row.slug, name: row.name, sortOrder: row.sort_order }));
  }

  async insertPending(input: NewListing): Promise<ListingRecord> {
    await this.pool.query(
      `INSERT INTO listings (id, seller_id, seller_name, title, description, price_cents, category_slug, picture_key, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, $9)`,
      [input.id, input.sellerId, input.sellerName, input.title, input.description, input.priceCents, input.categorySlug, input.pictureKey, input.createdAt],
    );
    const saved = await this.findById(input.id);
    if (saved === null) throw new Error("A saved listing could not be read");
    return saved;
  }

  async findById(id: string): Promise<ListingRecord | null> {
    const result = await this.pool.query<ListingRow>(findSql, [id]);
    const row = result.rows[0];
    return row ? toRecord(row) : null;
  }

  async revise(id: string, patch: ListingPatch, from: ItemStatus): Promise<ListingRecord | null> {
    const result = await this.pool.query(
      `UPDATE listings SET
         title = COALESCE($2, title), description = COALESCE($3, description), price_cents = COALESCE($4, price_cents),
         category_slug = COALESCE($5, category_slug), picture_key = COALESCE($6, picture_key),
         status = 'pending', hold_reason = NULL, queued = false, updated_at = now()
       WHERE id = $1 AND status = $7`,
      [id, patch.title ?? null, patch.description ?? null, patch.priceCents ?? null, patch.categorySlug ?? null, patch.pictureKey ?? null, from],
    );
    return result.rowCount === 0 ? null : this.findById(id);
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<ListingRecord | null> {
    const result = await this.pool.query("UPDATE listings SET status = $3, hold_reason = $4, queued = false, updated_at = now() WHERE id = $1 AND status = $2", [id, from, to, holdReason]);
    return result.rowCount === 0 ? null : this.findById(id);
  }

  async listUnqueued(limit: number): Promise<ListingRecord[]> {
    const result = await this.pool.query<ListingRow>(unqueuedSql, [limit]);
    return result.rows.map(toRecord);
  }

  async markQueued(id: string, status: ItemStatus): Promise<ListingRecord | null> {
    const result = await this.pool.query("UPDATE listings SET queued = true WHERE id = $1 AND status = $2 AND queued = false", [id, status]);
    return result.rowCount === 0 ? null : this.findById(id);
  }

  async archive(id: string): Promise<ListingRecord | null> {
    const result = await this.pool.query("UPDATE listings SET archived = true, updated_at = CASE WHEN archived THEN updated_at ELSE now() END WHERE id = $1", [id]);
    return result.rowCount === 0 ? null : this.findById(id);
  }

  async searchPublished(filter: SearchFilter): Promise<Page<ListingRecord>> {
    const result = await this.pool.query<CountedRow>(searchSql, [
      filter.text ?? null,
      filter.category ?? null,
      filter.minPrice ?? null,
      filter.maxPrice ?? null,
      filter.sort,
      filter.pageSize,
      (filter.page - 1) * filter.pageSize,
    ]);
    return toPage(result.rows);
  }

  async listBySeller(sellerId: string, scope: "public" | "own", page: number, pageSize: number): Promise<Page<ListingRecord>> {
    const result = await this.pool.query<CountedRow>(sellerSql, [sellerId, scope === "public", pageSize, (page - 1) * pageSize]);
    return toPage(result.rows);
  }

  async saveSeed(categories: Category[], listings: SeedListing[]): Promise<{ categories: number; listings: number }> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      let addedCategories = 0;
      for (const category of categories) {
        const result = await client.query("INSERT INTO categories (slug, name, sort_order) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING", [category.slug, category.name, category.sortOrder]);
        addedCategories += result.rowCount ?? 0;
      }
      let addedListings = 0;
      for (const listing of listings) {
        const result = await client.query(
          `INSERT INTO listings (id, seller_id, seller_name, title, description, price_cents, category_slug, picture_key, status, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'published', $9, $9) ON CONFLICT (id) DO NOTHING`,
          [listing.id, listing.sellerId, listing.sellerName, listing.title, listing.description, listing.priceCents, listing.categorySlug, listing.pictureKey, listing.createdAt],
        );
        addedListings += result.rowCount ?? 0;
      }
      await client.query("COMMIT");
      return { categories: addedCategories, listings: addedListings };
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
