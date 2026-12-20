import type { Category, ItemStatus, ListingPatch, ListingRecord, ListingRepository, NewListing, Page, SearchFilter, SeedListing } from "../../src/domain/ports.js";

/** The fake of the listing store. It follows the same rules as the PostgreSQL store (NF-COD-01). */
export class MemoryListingRepository implements ListingRepository {
  readonly categories: Category[] = [];
  readonly rows: ListingRecord[] = [];
  failPing = false;

  async listCategories(): Promise<Category[]> {
    return [...this.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  private categoryName(slug: string): string {
    const found = this.categories.find((c) => c.slug === slug);
    if (found === undefined) throw new Error("unknown category");
    return found.name;
  }

  async insertPending(input: NewListing): Promise<ListingRecord> {
    const row: ListingRecord = {
      ...input,
      categoryName: this.categoryName(input.categorySlug),
      status: "pending",
      holdReason: null,
      archived: false,
      queued: false,
      updatedAt: input.createdAt,
    };
    this.rows.push(row);
    return { ...row };
  }

  async findById(id: string): Promise<ListingRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    return row ? { ...row } : null;
  }

  async revise(id: string, patch: ListingPatch, from: ItemStatus): Promise<ListingRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== from) return null;
    Object.assign(row, patch);
    row.categoryName = this.categoryName(row.categorySlug);
    row.status = "pending";
    row.holdReason = null;
    row.queued = false;
    return { ...row };
  }

  async transition(id: string, from: ItemStatus, to: ItemStatus, holdReason: string | null): Promise<ListingRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== from) return null;
    row.status = to;
    row.holdReason = holdReason;
    row.queued = false;
    return { ...row };
  }

  async listUnqueued(limit: number): Promise<ListingRecord[]> {
    return this.rows
      .filter((r) => !r.queued && (r.status === "held" || r.status === "blocked"))
      .slice(0, limit)
      .map((r) => ({ ...r }));
  }

  async markQueued(id: string, status: ItemStatus): Promise<ListingRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined || row.status !== status || row.queued) return null;
    row.queued = true;
    return { ...row };
  }

  async archive(id: string): Promise<ListingRecord | null> {
    const row = this.rows.find((r) => r.id === id);
    if (row === undefined) return null;
    row.archived = true;
    return { ...row };
  }

  async searchPublished(filter: SearchFilter): Promise<Page<ListingRecord>> {
    const text = filter.text?.toLowerCase();
    const matched = this.rows.filter(
      (r) =>
        r.status === "published" &&
        !r.archived &&
        (text === undefined || r.title.toLowerCase().includes(text) || r.description.toLowerCase().includes(text)) &&
        (filter.category === undefined || r.categorySlug === filter.category) &&
        (filter.minPrice === undefined || r.priceCents >= filter.minPrice) &&
        (filter.maxPrice === undefined || r.priceCents <= filter.maxPrice),
    );
    const newest = (a: ListingRecord, b: ListingRecord): number => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1);
    const order: Record<SearchFilter["sort"], (a: ListingRecord, b: ListingRecord) => number> = {
      newest,
      price_asc: (a, b) => a.priceCents - b.priceCents || newest(a, b),
      price_desc: (a, b) => b.priceCents - a.priceCents || newest(a, b),
    };
    return this.slice(matched.sort(order[filter.sort]), filter.page, filter.pageSize);
  }

  async listBySeller(sellerId: string, scope: "public" | "own", page: number, pageSize: number): Promise<Page<ListingRecord>> {
    const mine = this.rows.filter((r) => r.sellerId === sellerId && (scope === "own" || (r.status === "published" && !r.archived)));
    return this.slice(
      mine.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1)),
      page,
      pageSize,
    );
  }

  private slice(all: ListingRecord[], page: number, pageSize: number): Page<ListingRecord> {
    return { items: all.slice((page - 1) * pageSize, page * pageSize).map((r) => ({ ...r })), total: all.length };
  }

  async saveSeed(categories: Category[], listings: SeedListing[]): Promise<{ categories: number; listings: number }> {
    let addedCategories = 0;
    let addedListings = 0;
    for (const category of categories) {
      if (this.categories.some((c) => c.slug === category.slug)) continue;
      this.categories.push({ ...category });
      addedCategories += 1;
    }
    for (const listing of listings) {
      if (this.rows.some((r) => r.id === listing.id)) continue;
      this.rows.push({
        ...listing,
        categoryName: this.categoryName(listing.categorySlug),
        status: "published",
        holdReason: null,
        archived: false,
        queued: false,
        updatedAt: listing.createdAt,
      });
      addedListings += 1;
    }
    return { categories: addedCategories, listings: addedListings };
  }

  async ping(): Promise<void> {
    if (this.failPing) throw new Error("connection refused at 127.0.0.1:5432 password=hunter2");
  }
}
