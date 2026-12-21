/**
 * The one interface through which UI code gets service data (NF-CLI-01). The real client makes server-side HTTP
 * calls and validates each answer with its contract schema. FakeMarketplaceClient serves tests. Both pass the
 * suite in tests/helpers/marketplace-client-contract.ts. One method per use case, split by feature interface.
 */
import type { z } from "zod";
import type { responseSchema as categoriesSchema } from "../../../../contracts/catalog/categories.schema";
import type { requestSchema as createRequest } from "../../../../contracts/catalog/listing-create.schema";
import type { listingDetail, listingPage, ownListingPage, sortField } from "../../../../contracts/catalog/listing-fields";
import type { requestSchema as updateRequest } from "../../../../contracts/catalog/listing-update.schema";
import type { responseSchema as picturesSchema } from "../../../../contracts/catalog/pictures.schema";
import type {
  createReviewSchema,
  messagePageSchema,
  messageSchema,
  reviewEligibilitySchema,
  reviewPageSchema,
  reviewSchema,
  reviewSummarySchema,
  sendMessageSchema,
  sentimentTrendSchema,
  threadPageSchema,
} from "./community-fields";
import type { ErrorCode } from "../../../../contracts/errors";
import type { responseSchema as auditSchema } from "../../../../contracts/moderation/audit.schema";
import type { requestSchema as decisionRequest } from "../../../../contracts/moderation/queue-decision.schema";
import type { responseSchema as queueListSchema } from "../../../../contracts/moderation/queue-list.schema";
import type { queueItem } from "../../../../contracts/moderation/queue-fields";
import type { requestSchema as placeOrderRequest } from "../../../../contracts/orders/order-create.schema";
import type { order, orderPage, sellerOrderPage } from "../../../../contracts/orders/order-fields";

/** The services that web calls. Trust is called by other services only. */
export const serviceNames = ["identity", "catalog", "community", "orders", "moderation"] as const;
export type ServiceName = (typeof serviceNames)[number];

/**
 * ok: the answer passed its schema. error: the service refused with one of its error codes and a safe message.
 * unavailable: no answer, a timeout, or an answer that failed its schema (NF-ZT-08).
 */
export type ClientResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "error"; error: { code: ErrorCode; message: string } }
  | { kind: "unavailable" };

export type ServiceHealth = { status: "ok" };

export interface ServiceHealthClient {
  getServiceHealth(service: ServiceName): Promise<ClientResult<ServiceHealth>>;
}

export type Categories = z.infer<typeof categoriesSchema>;
export type Pictures = z.infer<typeof picturesSchema>;
export type ListingDetail = z.infer<typeof listingDetail>;
export type ListingPage = z.infer<typeof listingPage>;
export type OwnListingPage = z.infer<typeof ownListingPage>;
export type CreateListingInput = z.infer<typeof createRequest>;
export type UpdateListingInput = z.infer<typeof updateRequest>;
export type SortName = z.infer<typeof sortField>;

/** Filters of a search. Prices are in cents. A field that is not set is not sent. */
export type SearchQuery = { q?: string; category?: string; minPrice?: number; maxPrice?: number; sort?: SortName; page?: number };

/** Who is calling on behalf of a visitor. Only the client IP, which catalog uses for its rate limit. */
export type CallContext = { clientIp?: string };

/**
 * The catalog use cases of web (F-WEB-03 to F-WEB-08). The cookie is the session cookie header of the visitor.
 * It is optional on reads, where it only lets an owner see an unpublished listing, and needed on own listings,
 * create, update and archive.
 */
export interface CatalogClient {
  getCategories(): Promise<ClientResult<Categories>>;
  getPictures(): Promise<ClientResult<Pictures>>;
  getHomeFeed(): Promise<ClientResult<ListingPage>>;
  searchListings(query: SearchQuery): Promise<ClientResult<ListingPage>>;
  getListing(id: string, cookie?: string): Promise<ClientResult<ListingDetail>>;
  getSellerListings(sellerId: string, page?: number): Promise<ClientResult<ListingPage>>;
  getOwnListings(cookie: string, page?: number): Promise<ClientResult<OwnListingPage>>;
  createListing(cookie: string, input: CreateListingInput, context?: CallContext): Promise<ClientResult<ListingDetail>>;
  updateListing(cookie: string, id: string, patch: UpdateListingInput, context?: CallContext): Promise<ClientResult<ListingDetail>>;
  archiveListing(cookie: string, id: string, context?: CallContext): Promise<ClientResult<ListingDetail>>;
}

export type Order = z.infer<typeof order>;
export type OrderPage = z.infer<typeof orderPage>;
export type SellerOrderPage = z.infer<typeof sellerOrderPage>;
export type PlaceOrderInput = z.infer<typeof placeOrderRequest>;

/**
 * The orders use cases of web (F-WEB-14 to F-WEB-16). Every call needs the session cookie of the visitor. The
 * order is priced by orders from catalog, so the input has no price (F-ORD-01).
 */
export interface OrdersClient {
  placeOrder(cookie: string, input: PlaceOrderInput, context?: CallContext): Promise<ClientResult<Order>>;
  getOrders(cookie: string, page?: number): Promise<ClientResult<OrderPage>>;
  getOrder(cookie: string, id: string): Promise<ClientResult<Order>>;
  getSellerOrders(cookie: string, page?: number): Promise<ClientResult<SellerOrderPage>>;
}

export type Message = z.infer<typeof messageSchema>;
export type ThreadPage = z.infer<typeof threadPageSchema>;
export type MessagePage = z.infer<typeof messagePageSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

/**
 * The community use cases of web for messages (F-WEB-12). Every call needs the session cookie of the visitor.
 * Community decides who may write and who sees what (NF-SEC-03), web only shows the answer.
 */
export interface CommunityClient {
  sendMessage(cookie: string, input: SendMessageInput, context?: CallContext): Promise<ClientResult<Message>>;
  getInbox(cookie: string, page?: number): Promise<ClientResult<ThreadPage>>;
  getThread(cookie: string, listingId: string, buyerId: string, page?: number): Promise<ClientResult<MessagePage>>;
}

export type Review = z.infer<typeof reviewSchema>;
export type ReviewPage = z.infer<typeof reviewPageSchema>;
export type ReviewSummary = z.infer<typeof reviewSummarySchema>;
export type ReviewEligibility = z.infer<typeof reviewEligibilitySchema>;
export type SentimentTrend = z.infer<typeof sentimentTrendSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;

/**
 * The community use cases of web for reviews (F-WEB-17 to F-WEB-19). Reads of reviews and summaries need no session.
 * Eligibility, creating and the trend need the session cookie. Community decides who may review and who sees the trend.
 */
export interface ReviewsClient {
  getListingReviews(listingId: string, page?: number): Promise<ClientResult<ReviewPage>>;
  getListingReviewSummary(listingId: string): Promise<ClientResult<ReviewSummary>>;
  getSellerReviewSummary(sellerId: string): Promise<ClientResult<ReviewSummary>>;
  getReviewEligibility(cookie: string, listingId: string): Promise<ClientResult<ReviewEligibility>>;
  createReview(cookie: string, input: CreateReviewInput, context?: CallContext): Promise<ClientResult<Review>>;
  getSentimentTrend(cookie: string, sellerId: string): Promise<ClientResult<SentimentTrend>>;
}

export type QueueItem = z.infer<typeof queueItem>;
export type QueuePage = z.infer<typeof queueListSchema>;
export type AuditPage = z.infer<typeof auditSchema>;
export type DecisionInput = z.infer<typeof decisionRequest>;

/**
 * The moderation use cases of web (F-WEB-10). Every call needs the session cookie of the visitor. Moderation checks the
 * moderator role itself (NF-ZT-11), web only shows the answer. The actor of a decision is the session user.
 */
export interface ModerationClient {
  getModerationQueue(cookie: string, page?: number): Promise<ClientResult<QueuePage>>;
  decideQueueItem(cookie: string, itemId: string, input: DecisionInput, context?: CallContext): Promise<ClientResult<QueueItem>>;
  getModerationAudit(cookie: string, page?: number): Promise<ClientResult<AuditPage>>;
}

/** Feature interfaces are added here as their Parts are built. */
export interface MarketplaceClient extends ServiceHealthClient, CatalogClient, OrdersClient, CommunityClient, ReviewsClient, ModerationClient {}
