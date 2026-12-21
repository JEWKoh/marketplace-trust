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
