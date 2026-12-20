import { fakeCategories, fakeListings, fakePictures, fakeUserOf, type FakeListing } from "./fake-catalog-data";
import type {
  Categories,
  ClientResult,
  CallContext,
  CreateListingInput,
  ListingDetail,
  ListingPage,
  MarketplaceClient,
  OwnListingPage,
  Pictures,
  SearchQuery,
  ServiceHealth,
  ServiceName,
  UpdateListingInput,
} from "./marketplace-client";

type FakeOptions = {
  unavailable?: readonly ServiceName[] | "all";
  /** The listings the fake catalog starts with. The default is the 12 seeded ones. */
  listings?: readonly FakeListing[];
};

const pageSize = 12;
const homeSize = 8;

const refuse = (code: "E_NOT_FOUND" | "E_FORBIDDEN" | "E_UNAUTHENTICATED", message: string): ClientResult<never> => ({ kind: "error", error: { code, message } });
const notFound = (): ClientResult<never> => refuse("E_NOT_FOUND", "We could not find that.");

function card(listing: FakeListing): ListingPage["items"][number] {
  const { id, title, priceCents, pictureKey, categorySlug, sellerId, sellerName, createdAt } = listing;
  return { id, title, priceCents, pictureKey, categorySlug, sellerId, sellerName, createdAt };
}

const newestFirst = (a: FakeListing, b: FakeListing): number => b.createdAt.localeCompare(a.createdAt);

/** In-memory MarketplaceClient for component and hook tests. It makes no network call. */
export class FakeMarketplaceClient implements MarketplaceClient {
  readonly calls: string[] = [];
  private readonly unavailable: readonly ServiceName[] | "all";
  private listings: FakeListing[];

  constructor(options: FakeOptions = {}) {
    this.unavailable = options.unavailable ?? [];
    this.listings = [...(options.listings ?? fakeListings)];
  }

  private down(service: ServiceName): boolean {
    return this.unavailable === "all" || this.unavailable.includes(service);
  }

  private record<T>(name: string, answer: () => ClientResult<T>): Promise<ClientResult<T>> {
    this.calls.push(name);
    return Promise.resolve(this.down("catalog") ? { kind: "unavailable" } : answer());
  }

  private visible(): FakeListing[] {
    return this.listings.filter((listing) => listing.status === "published" && !listing.archived).sort(newestFirst);
  }

  async getServiceHealth(service: ServiceName): Promise<ClientResult<ServiceHealth>> {
    this.calls.push(`getServiceHealth:${service}`);
    if (this.down(service)) return { kind: "unavailable" };
    return { kind: "ok", data: { status: "ok" } };
  }

  getCategories(): Promise<ClientResult<Categories>> {
    return this.record("getCategories", () => ({ kind: "ok", data: { categories: fakeCategories } }));
  }

  getPictures(): Promise<ClientResult<Pictures>> {
    return this.record("getPictures", () => ({ kind: "ok", data: { pictures: fakePictures } }));
  }

  getHomeFeed(): Promise<ClientResult<ListingPage>> {
    return this.record("getHomeFeed", () => {
      const items = this.visible().slice(0, homeSize).map(card);
      return { kind: "ok", data: { items, page: 1, pageSize, total: items.length } };
    });
  }

  searchListings(query: SearchQuery): Promise<ClientResult<ListingPage>> {
    return this.record("searchListings", () => {
      const text = query.q?.toLowerCase();
      let found = this.visible().filter(
        (listing) =>
          (text === undefined || listing.title.toLowerCase().includes(text) || listing.description.toLowerCase().includes(text)) &&
          (query.category === undefined || listing.categorySlug === query.category) &&
          (query.minPrice === undefined || listing.priceCents >= query.minPrice) &&
          (query.maxPrice === undefined || listing.priceCents <= query.maxPrice),
      );
      if (query.sort === "price_asc") found = found.sort((a, b) => a.priceCents - b.priceCents);
      if (query.sort === "price_desc") found = found.sort((a, b) => b.priceCents - a.priceCents);
      const page = query.page ?? 1;
      return { kind: "ok", data: { items: found.slice((page - 1) * pageSize, page * pageSize).map(card), page, pageSize, total: found.length } };
    });
  }

  getListing(id: string, cookie?: string): Promise<ClientResult<ListingDetail>> {
    return this.record("getListing", () => {
      const listing = this.listings.find((candidate) => candidate.id === id);
      if (listing === undefined) return notFound();
      const isOwner = fakeUserOf(cookie) === listing.sellerId;
      const isPublic = listing.status === "published" && !listing.archived;
      return isOwner || isPublic ? { kind: "ok", data: listing } : notFound();
    });
  }

  getSellerListings(sellerId: string, page = 1): Promise<ClientResult<ListingPage>> {
    return this.record("getSellerListings", () => {
      const own = this.visible().filter((listing) => listing.sellerId === sellerId);
      return { kind: "ok", data: { items: own.slice((page - 1) * pageSize, page * pageSize).map(card), page, pageSize, total: own.length } };
    });
  }

  getOwnListings(cookie: string, page = 1): Promise<ClientResult<OwnListingPage>> {
    return this.record("getOwnListings", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Sign in to continue.");
      const own = this.listings.filter((listing) => listing.sellerId === user).sort(newestFirst);
      return { kind: "ok", data: { items: own.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: own.length } };
    });
  }

  createListing(cookie: string, input: CreateListingInput, _context?: CallContext): Promise<ClientResult<ListingDetail>> {
    return this.record("createListing", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Sign in to continue.");
      const now = new Date().toISOString();
      const created: FakeListing = {
        ...input,
        id: crypto.randomUUID(),
        categoryName: fakeCategories.find((category) => category.slug === input.categorySlug)?.name ?? input.categorySlug,
        sellerId: user,
        sellerName: "Fake Seller",
        status: "published",
        holdReason: null,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      this.listings.push(created);
      return { kind: "ok", data: created };
    });
  }

  updateListing(cookie: string, id: string, patch: UpdateListingInput, _context?: CallContext): Promise<ClientResult<ListingDetail>> {
    return this.record("updateListing", () => this.change(cookie, id, (listing) => ({ ...listing, ...patch, status: "published", holdReason: null, updatedAt: new Date().toISOString() })));
  }

  archiveListing(cookie: string, id: string, _context?: CallContext): Promise<ClientResult<ListingDetail>> {
    return this.record("archiveListing", () => this.change(cookie, id, (listing) => ({ ...listing, archived: true, updatedAt: new Date().toISOString() })));
  }

  private change(cookie: string, id: string, apply: (listing: FakeListing) => FakeListing): ClientResult<ListingDetail> {
    const user = fakeUserOf(cookie);
    if (user === null) return refuse("E_UNAUTHENTICATED", "Sign in to continue.");
    const index = this.listings.findIndex((listing) => listing.id === id);
    const listing = this.listings[index];
    if (listing === undefined) return notFound();
    if (listing.sellerId !== user) return refuse("E_FORBIDDEN", "You do not have access to this.");
    const next = apply(listing);
    this.listings[index] = next;
    return { kind: "ok", data: next };
  }
}
