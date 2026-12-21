import { z } from "zod";
import { checksField, priorityField, ownerStatusField, queueItem, sourceServiceField, sourceTypeField } from "./queue-fields.js";

/**
 * POST /internal/v1/queue. Catalog, community and orders. The token fixes the source service, so a body that names
 * another one is E_FORBIDDEN. There is no actor field. 201 for a new item, 200 for the one that exists.
 */
export const requestSchema = z.strictObject({
  sourceService: sourceServiceField.optional(),
  sourceType: sourceTypeField,
  sourceId: z.uuid(),
  text: z.string().min(1).max(2000),
  status: ownerStatusField,
  reason: z.string().min(1).max(60),
  priority: priorityField,
  checks: checksField.refine((checks) => Object.keys(checks).length <= 8).optional(),
});

export const responseSchema = queueItem;
