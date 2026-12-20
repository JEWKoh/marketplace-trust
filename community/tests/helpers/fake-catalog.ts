import { randomUUID } from "node:crypto";
import { AppError } from "../../src/domain/errors.js";
import type { CatalogClient, CatalogListing } from "../../src/domain/ports.js";

/** The fake of catalog. It knows listings by id and it can be switched off. */
export class FakeCatalog implements CatalogClient {
  readonly listings = new Map<string, CatalogListing>();
  readonly calls: string[] = [];
  down = false;

  add(overrides: Partial<CatalogListing> & { sellerId: string }): CatalogListing {
    const listing: CatalogListing = {
      id: randomUUID(),
      title: "Stoneware Mug",
      priceCents: 1800,
      status: "published",
      pictureKey: "mug",
      ...overrides,
    };
    this.listings.set(listing.id, listing);
    return { ...listing };
  }

  async listing(id: string): Promise<CatalogListing | null> {
    this.calls.push(id);
    if (this.down) throw new AppError("E_UPSTREAM");
    const found = this.listings.get(id);
    return found ? { ...found } : null;
  }
}
