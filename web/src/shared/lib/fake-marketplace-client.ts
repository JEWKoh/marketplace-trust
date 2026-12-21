import { fakeCategories, fakeListings, fakePictures, fakeUserOf, type FakeListing } from "./fake-catalog-data";
import type {
  Categories,
  ClientResult,
  CallContext,
  CreateListingInput,
  Message,
  MessagePage,
  SendMessageInput,
  ThreadPage,
  ListingDetail,
  ListingPage,
  MarketplaceClient,
  Order,
  OrderPage,
  OwnListingPage,
  PlaceOrderInput,
  SellerOrderPage,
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
  /** The status that the fake gives every new message. Community decides it through trust in the real system. */
  messageStatus?: Message["status"];
};

const pageSize = 12;
const orderPageSize = 20;
const homeSize = 8;
const messagePageSize = 20;

const refuse = (code: "E_NOT_FOUND" | "E_FORBIDDEN" | "E_UNAUTHENTICATED", message: string): ClientResult<never> => ({ kind: "error", error: { code, message } });
const notFound = (): ClientResult<never> => refuse("E_NOT_FOUND", "We could not find that.");

function card(listing: FakeListing): ListingPage["items"][number] {
  const { id, title, priceCents, pictureKey, categorySlug, sellerId, sellerName, createdAt } = listing;
  return { id, title, priceCents, pictureKey, categorySlug, sellerId, sellerName, createdAt };
}

/** An order without the fake's private buyer id. */
function toOrder({ buyerId: _buyerId, ...order }: Order & { buyerId: string }): Order {
  return order;
}

const newestFirst = (a: FakeListing, b: FakeListing): number => b.createdAt.localeCompare(a.createdAt);

/** In-memory MarketplaceClient for component and hook tests. It makes no network call. */
export class FakeMarketplaceClient implements MarketplaceClient {
  readonly calls: string[] = [];
  private readonly unavailable: readonly ServiceName[] | "all";
  private listings: FakeListing[];
  private orders: (Order & { buyerId: string })[] = [];
  private messages: Message[] = [];
  private readonly messageStatus: Message["status"];

  constructor(options: FakeOptions = {}) {
    this.unavailable = options.unavailable ?? [];
    this.listings = [...(options.listings ?? fakeListings)];
    this.messageStatus = options.messageStatus ?? "published";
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

  private orderCall<T>(name: string, answer: () => ClientResult<T>): Promise<ClientResult<T>> {
    this.calls.push(name);
    return Promise.resolve(this.down("orders") ? { kind: "unavailable" } : answer());
  }

  placeOrder(cookie: string, input: PlaceOrderInput, _context?: CallContext): Promise<ClientResult<Order>> {
    return this.orderCall("placeOrder", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Please sign in.");
      const lines: Order["lines"] = [];
      for (const line of input.lines) {
        const listing = this.listings.find((candidate) => candidate.id === line.listingId && candidate.status === "published" && !candidate.archived);
        if (listing === undefined) return { kind: "error", error: { code: "E_VALIDATION", message: "The request is not valid." } };
        if (listing.sellerId === user) return refuse("E_FORBIDDEN", "You are not allowed to do this.");
        lines.push({ listingId: listing.id, sellerId: listing.sellerId, title: listing.title, unitPriceCents: listing.priceCents, quantity: line.quantity });
      }
      const order = {
        id: crypto.randomUUID(),
        orderNumber: 1001 + this.orders.length,
        status: "published" as const,
        totalCents: lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0),
        address: input.address,
        lines,
        createdAt: new Date().toISOString(),
        buyerId: user,
      };
      this.orders.unshift(order);
      return { kind: "ok", data: toOrder(order) };
    });
  }

  getOrders(cookie: string, page = 1): Promise<ClientResult<OrderPage>> {
    return this.orderCall("getOrders", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Please sign in.");
      const own = this.orders.filter((order) => order.buyerId === user);
      return { kind: "ok", data: { items: own.slice((page - 1) * orderPageSize, page * orderPageSize).map(toOrder), page, pageSize: orderPageSize, total: own.length } };
    });
  }

  getOrder(cookie: string, id: string): Promise<ClientResult<Order>> {
    return this.orderCall("getOrder", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Please sign in.");
      const found = this.orders.find((order) => order.id === id && order.buyerId === user);
      return found === undefined ? refuse("E_NOT_FOUND", "Not found.") : { kind: "ok", data: toOrder(found) };
    });
  }

  getSellerOrders(cookie: string, page = 1): Promise<ClientResult<SellerOrderPage>> {
    return this.orderCall("getSellerOrders", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Please sign in.");
      const mine = this.orders
        .filter((order) => order.lines.some((line) => line.sellerId === user))
        .map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          buyerName: order.address.name,
          lines: order.lines.filter((line) => line.sellerId === user).map(({ listingId, title, unitPriceCents, quantity }) => ({ listingId, title, unitPriceCents, quantity })),
          createdAt: order.createdAt,
        }));
      return { kind: "ok", data: { items: mine.slice((page - 1) * orderPageSize, page * orderPageSize), page, pageSize: orderPageSize, total: mine.length } };
    });
  }

  private messageCall<T>(name: string, answer: () => ClientResult<T>): Promise<ClientResult<T>> {
    this.calls.push(name);
    return Promise.resolve(this.down("community") ? { kind: "unavailable" } : answer());
  }

  /** The messages that a user may see: only the participants of a thread, the other side's messages only when published (NF-FS-01). */
  private visibleTo(user: string): Message[] {
    return this.messages.filter((message) => {
      const sellerId = this.listings.find((listing) => listing.id === message.listingId)?.sellerId;
      const participant = message.buyerId === user || sellerId === user;
      return participant && (message.senderId === user || message.status === "published");
    });
  }

  sendMessage(cookie: string, input: SendMessageInput, _context?: CallContext): Promise<ClientResult<Message>> {
    return this.messageCall("sendMessage", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Please sign in.");
      const listing = this.listings.find((candidate) => candidate.id === input.listingId && candidate.status === "published" && !candidate.archived);
      if (listing === undefined) return notFound();
      let buyerId = user;
      if (listing.sellerId === user) {
        const known = input.buyerId !== undefined && this.messages.some((m) => m.listingId === listing.id && m.buyerId === input.buyerId && m.status === "published");
        if (input.buyerId === undefined || !known) return refuse("E_FORBIDDEN", "You are not allowed to do this.");
        buyerId = input.buyerId;
      } else if (input.buyerId !== undefined && input.buyerId !== user) {
        return refuse("E_FORBIDDEN", "You are not allowed to do this.");
      }
      const message: Message = {
        id: crypto.randomUUID(),
        listingId: listing.id,
        buyerId,
        senderId: user,
        body: input.body,
        status: this.messageStatus,
        createdAt: new Date(Date.UTC(2026, 0, 1) + this.messages.length * 1000).toISOString(),
      };
      this.messages.push(message);
      return { kind: "ok", data: message };
    });
  }

  getInbox(cookie: string, page = 1): Promise<ClientResult<ThreadPage>> {
    return this.messageCall("getInbox", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Please sign in.");
      const last = new Map<string, Message>();
      for (const message of this.visibleTo(user)) last.set(`${message.listingId}/${message.buyerId}`, message);
      const threads = [...last.values()]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((lastMessage) => ({
          listingId: lastMessage.listingId,
          buyerId: lastMessage.buyerId,
          sellerId: this.listings.find((listing) => listing.id === lastMessage.listingId)?.sellerId ?? "",
          lastMessage,
        }));
      return { kind: "ok", data: { items: threads.slice((page - 1) * messagePageSize, page * messagePageSize), page, pageSize: messagePageSize, total: threads.length } };
    });
  }

  getThread(cookie: string, listingId: string, buyerId: string, page = 1): Promise<ClientResult<MessagePage>> {
    return this.messageCall("getThread", () => {
      const user = fakeUserOf(cookie);
      if (user === null) return refuse("E_UNAUTHENTICATED", "Please sign in.");
      const shown = this.visibleTo(user).filter((message) => message.listingId === listingId && message.buyerId === buyerId);
      if (shown.length === 0) return notFound();
      return { kind: "ok", data: { items: shown.slice((page - 1) * messagePageSize, page * messagePageSize), page, pageSize: messagePageSize, total: shown.length } };
    });
  }

  /** Test helper: moderation changes an order status in the real system (Part 8). */
  setOrderStatus(id: string, status: Order["status"]): void {
    this.orders = this.orders.map((order) => (order.id === id ? { ...order, status } : order));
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
