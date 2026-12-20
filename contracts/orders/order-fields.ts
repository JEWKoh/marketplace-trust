import { z } from "zod";

/** The shared vocabulary of SPEC.md section 5.5. For an order, published means confirmed. */
export const orderStatus = z.enum(["pending", "published", "held", "blocked"]);

/** Order limits and field caps come from SPEC.md section 4. */
export const quantityField = z.number().int().min(1).max(10);
export const unitPriceField = z.number().int().min(100).max(1000000);
export const totalField = z.number().int().min(100).max(100000000);
export const orderNumberField = z.number().int().min(1);
export const titleField = z.string().min(1).max(80);
export const sellerIdField = z.string().min(1).max(64);
export const buyerNameField = z.string().min(1).max(60);
export const pageQueryField = z
  .string()
  .regex(/^\d{1,4}$/)
  .refine((value) => Number(value) >= 1);

/** A saved order stores no payment data, so 13 to 19 digits in a row are never text we keep (F-ORD-02). */
export const cardLikeDigits = /\d{13,19}/;
const addressText = z
  .string()
  .min(1)
  .max(100)
  .refine((value) => !cardLikeDigits.test(value));

export const addressFields = {
  name: addressText,
  line1: addressText,
  city: addressText,
  postcode: addressText,
  country: addressText,
};
export const address = z.strictObject(addressFields);

export const orderLine = z.strictObject({
  listingId: z.uuid(),
  sellerId: sellerIdField,
  title: titleField,
  unitPriceCents: unitPriceField,
  quantity: quantityField,
});

/** What the buyer sees of an order. There is no hold reason: the buyer sees the status in words only. */
export const order = z.strictObject({
  id: z.uuid(),
  orderNumber: orderNumberField,
  status: orderStatus,
  totalCents: totalField,
  address,
  lines: z.array(orderLine).min(1).max(10),
  createdAt: z.iso.datetime(),
});

const pageFields = {
  page: z.number().int().min(1),
  pageSize: z.literal(20),
  total: z.number().int().min(0),
};

export const orderPage = z.strictObject({ items: z.array(order).max(20), ...pageFields });

/** One order as a seller sees it: only the seller's own lines, the buyer's display name, and no address. */
export const sellerOrderLine = z.strictObject({
  listingId: z.uuid(),
  title: titleField,
  unitPriceCents: unitPriceField,
  quantity: quantityField,
});

export const sellerOrder = z.strictObject({
  id: z.uuid(),
  orderNumber: orderNumberField,
  status: orderStatus,
  buyerName: buyerNameField,
  lines: z.array(sellerOrderLine).min(1).max(10),
  createdAt: z.iso.datetime(),
});

export const sellerOrderPage = z.strictObject({ items: z.array(sellerOrder).max(20), ...pageFields });
