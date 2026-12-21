import { responseSchema as categoriesSchema } from "../../../../contracts/catalog/categories.schema";
import { responseSchema as listingByIdSchema } from "../../../../contracts/catalog/listing-by-id.schema";
import { responseSchema as listingsSearchSchema } from "../../../../contracts/catalog/listings-search.schema";
import { responseSchema as meListingsSchema } from "../../../../contracts/catalog/me-listings.schema";
import { responseSchema as picturesSchema } from "../../../../contracts/catalog/pictures.schema";
import { responseSchema as sellerListingsSchema } from "../../../../contracts/catalog/seller-listings.schema";
import { responseSchema as auditSchema } from "../../../../contracts/moderation/audit.schema";
import { responseSchema as decisionSchema } from "../../../../contracts/moderation/queue-decision.schema";
import { responseSchema as queueListSchema } from "../../../../contracts/moderation/queue-list.schema";
import { responseSchema as orderByIdSchema } from "../../../../contracts/orders/order-by-id.schema";
import { responseSchema as orderCreateSchema } from "../../../../contracts/orders/order-create.schema";
import { responseSchema as ordersListSchema } from "../../../../contracts/orders/orders-list.schema";
import { responseSchema as sellerOrdersSchema } from "../../../../contracts/orders/seller-orders.schema";
import { messagePageSchema, messageSchema, reviewEligibilitySchema, reviewPageSchema, reviewSchema, reviewSummarySchema, sentimentTrendSchema, threadPageSchema } from "../../shared/lib/community-fields";
import { responseSchema as healthSchema } from "../../../../contracts/service-wide/health.schema";
import type { ClientResult, MarketplaceClient, SearchQuery, ServiceHealth, ServiceName } from "../../shared/lib/marketplace-client";
import type { Env } from "../config/web";
import { callService } from "./service-call";

export { healthSchema };

type ClientOptions = { fetchImpl?: typeof fetch; env?: Env };

/** A path with a query string. Only fields that are set are sent, and every value is encoded. */
function withQuery(path: string, fields: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(fields)) if (value !== undefined) query.set(name, String(value));
  const text = query.toString();
  return text === "" ? path : `${path}?${text}`;
}

/** The real MarketplaceClient. Server code only: it reads tokens from the environment. */
export function createHttpMarketplaceClient(options: ClientOptions = {}): MarketplaceClient {
  const base = { service: "catalog", fetchImpl: options.fetchImpl, env: options.env } as const;
  const ordersBase = { service: "orders", fetchImpl: options.fetchImpl, env: options.env } as const;
  const communityBase = { service: "community", fetchImpl: options.fetchImpl, env: options.env } as const;
  const moderationBase = { service: "moderation", fetchImpl: options.fetchImpl, env: options.env } as const;
  return {
    getServiceHealth(service: ServiceName): Promise<ClientResult<ServiceHealth>> {
      return callService({ service, path: "/health", schema: healthSchema, withToken: false, fetchImpl: options.fetchImpl, env: options.env });
    },
    getCategories: () => callService({ ...base, path: "/v1/categories", schema: categoriesSchema }),
    getPictures: () => callService({ ...base, path: "/v1/pictures", schema: picturesSchema }),
    getHomeFeed: () => callService({ ...base, path: withQuery("/v1/listings", { feed: "home" }), schema: listingsSearchSchema }),
    searchListings: (query: SearchQuery) => callService({ ...base, path: withQuery("/v1/listings", { ...query }), schema: listingsSearchSchema }),
    getListing: (id, cookie) => callService({ ...base, path: `/v1/listings/${encodeURIComponent(id)}`, schema: listingByIdSchema, cookie }),
    getSellerListings: (sellerId, page) =>
      callService({ ...base, path: withQuery(`/v1/sellers/${encodeURIComponent(sellerId)}/listings`, { page }), schema: sellerListingsSchema }),
    getOwnListings: (cookie, page) => callService({ ...base, path: withQuery("/v1/me/listings", { page }), schema: meListingsSchema, cookie }),
    createListing: (cookie, input, context) =>
      callService({ ...base, method: "POST", path: "/v1/listings", body: input, schema: listingByIdSchema, cookie, clientIp: context?.clientIp }),
    updateListing: (cookie, id, patch, context) =>
      callService({ ...base, method: "PATCH", path: `/v1/listings/${encodeURIComponent(id)}`, body: patch, schema: listingByIdSchema, cookie, clientIp: context?.clientIp }),
    archiveListing: (cookie, id, context) =>
      callService({ ...base, method: "POST", path: `/v1/listings/${encodeURIComponent(id)}/archive`, body: {}, schema: listingByIdSchema, cookie, clientIp: context?.clientIp }),
    placeOrder: (cookie, input, context) =>
      callService({ ...ordersBase, method: "POST", path: "/v1/orders", body: input, schema: orderCreateSchema, cookie, clientIp: context?.clientIp }),
    getOrders: (cookie, page) => callService({ ...ordersBase, path: withQuery("/v1/orders", { page }), schema: ordersListSchema, cookie }),
    getOrder: (cookie, id) => callService({ ...ordersBase, path: `/v1/orders/${encodeURIComponent(id)}`, schema: orderByIdSchema, cookie }),
    getSellerOrders: (cookie, page) => callService({ ...ordersBase, path: withQuery("/v1/seller/orders", { page }), schema: sellerOrdersSchema, cookie }),
    sendMessage: (cookie, input, context) =>
      callService({ ...communityBase, method: "POST", path: "/v1/messages", body: input, schema: messageSchema, cookie, clientIp: context?.clientIp }),
    getInbox: (cookie, page) => callService({ ...communityBase, path: withQuery("/v1/inbox", { page }), schema: threadPageSchema, cookie }),
    getThread: (cookie, listingId, buyerId, page) =>
      callService({
        ...communityBase,
        path: withQuery(`/v1/threads/${encodeURIComponent(listingId)}/${encodeURIComponent(buyerId)}/messages`, { page }),
        schema: messagePageSchema,
        cookie,
      }),
    getListingReviews: (listingId, page) =>
      callService({ ...communityBase, path: withQuery(`/v1/listings/${encodeURIComponent(listingId)}/reviews`, { page }), schema: reviewPageSchema }),
    getListingReviewSummary: (listingId) => callService({ ...communityBase, path: `/v1/listings/${encodeURIComponent(listingId)}/review-summary`, schema: reviewSummarySchema }),
    getSellerReviewSummary: (sellerId) => callService({ ...communityBase, path: `/v1/sellers/${encodeURIComponent(sellerId)}/review-summary`, schema: reviewSummarySchema }),
    getReviewEligibility: (cookie, listingId) =>
      callService({ ...communityBase, path: `/v1/listings/${encodeURIComponent(listingId)}/review-eligibility`, schema: reviewEligibilitySchema, cookie }),
    createReview: (cookie, input, context) =>
      callService({ ...communityBase, method: "POST", path: "/v1/reviews", body: input, schema: reviewSchema, cookie, clientIp: context?.clientIp }),
    getSentimentTrend: (cookie, sellerId) =>
      callService({ ...communityBase, path: `/v1/sellers/${encodeURIComponent(sellerId)}/sentiment-trend`, schema: sentimentTrendSchema, cookie }),
    getModerationQueue: (cookie, page) => callService({ ...moderationBase, path: withQuery("/v1/queue", { page }), schema: queueListSchema, cookie }),
    decideQueueItem: (cookie, itemId, input, context) =>
      callService({ ...moderationBase, method: "POST", path: `/v1/queue/${encodeURIComponent(itemId)}/decision`, body: input, schema: decisionSchema, cookie, clientIp: context?.clientIp }),
    getModerationAudit: (cookie, page) => callService({ ...moderationBase, path: withQuery("/v1/audit", { page }), schema: auditSchema, cookie }),
  };
}
