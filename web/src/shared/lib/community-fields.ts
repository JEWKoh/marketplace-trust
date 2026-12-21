import { z } from "zod";

/**
 * What web accepts from community for messages (design.md of Part 6, section 2). The shapes are strict, so an answer with
 * a field that is not listed here, such as a hold reason, counts as unavailable (NF-ZT-08).
 */
export const messageStatus = z.enum(["pending", "published", "held", "blocked"]);
export const userIdField = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export const messageBodyMax = 1000;

export const messageSchema = z.strictObject({
  id: z.uuid(),
  listingId: z.uuid(),
  buyerId: userIdField,
  senderId: userIdField,
  body: z.string().min(1).max(messageBodyMax),
  status: messageStatus,
  createdAt: z.iso.datetime(),
});

export const threadSchema = z.strictObject({
  listingId: z.uuid(),
  buyerId: userIdField,
  sellerId: userIdField,
  lastMessage: messageSchema,
});

const pageFields = { page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), total: z.number().int().min(0) };
export const threadPageSchema = z.strictObject({ items: z.array(threadSchema).max(100), ...pageFields });
export const messagePageSchema = z.strictObject({ items: z.array(messageSchema).max(100), ...pageFields });

/** The body of POST /api/messages and of POST /v1/messages. A seller names the buyer of the thread. Text is never trimmed (NF-SEC-11). */
export const sendMessageSchema = z.strictObject({ listingId: z.uuid(), buyerId: userIdField.optional(), body: z.string().min(1).max(messageBodyMax) });

/**
 * What web accepts from community for reviews (F-WEB-17..F-WEB-19). A review shows its author name, stars, text, label and
 * status. A hold reason, a buyer id or a probability would make the answer unavailable (NF-ZT-08).
 */
export const reviewStatus = z.enum(["pending", "published", "held", "blocked"]);
export const sentimentLabel = z.enum(["positive", "mixed", "negative"]);
export const reviewBodyMax = 1000;
export const reviewStars = z.number().int().min(1).max(5);

export const reviewSchema = z.strictObject({
  id: z.uuid(),
  listingId: z.uuid(),
  authorName: z.string().min(1).max(60),
  stars: reviewStars,
  body: z.string().min(1).max(reviewBodyMax),
  sentimentLabel: sentimentLabel.nullable(),
  status: reviewStatus,
  createdAt: z.iso.datetime(),
});

export const reviewPageSchema = z.strictObject({ items: z.array(reviewSchema).max(100), ...pageFields });

const share = z.number().min(0).max(1);
export const reviewSummarySchema = z.strictObject({
  count: z.number().int().min(0),
  averageStars: z.number().min(1).max(5).optional(),
  positive: z.number().int().min(0),
  mixed: z.number().int().min(0),
  negative: z.number().int().min(0),
  positiveShare: share.optional(),
  fewReviews: z.boolean(),
});

export const reviewEligibilitySchema = z.strictObject({ eligible: z.boolean(), reason: z.enum(["ok", "no_order", "already_reviewed"]) });

export const trendWeekSchema = z.strictObject({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), count: z.number().int().min(0), positiveShare: share.optional() });
export const sentimentTrendSchema = z.strictObject({ weeks: z.array(trendWeekSchema).length(8) });

/** The body of POST /api/reviews and of POST /v1/reviews. The author is the session user. Text is never trimmed (NF-SEC-11). */
export const createReviewSchema = z.strictObject({ listingId: z.uuid(), stars: reviewStars, body: z.string().min(1).max(reviewBodyMax) });
