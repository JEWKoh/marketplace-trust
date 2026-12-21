import { AppError } from "../domain/errors.js";
import type { OrdersClient } from "../domain/ports.js";
import { ordersEligibilityResponse } from "../domain/schemas.js";
import { callService } from "./service-call.js";

export interface OrdersClientOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

/**
 * Asks orders whether a buyer has a confirmed order for a listing (GET /internal/v1/eligibility, community_to_orders
 * token). Any failure is E_UPSTREAM and never "eligible", because eligibility must be confirmed (NF-ZT-05).
 */
export class HttpOrdersClient implements OrdersClient {
  constructor(private readonly options: OrdersClientOptions) {}

  async eligible(buyerId: string, listingId: string): Promise<boolean> {
    const query = new URLSearchParams({ buyerId, listingId });
    const result = await callService({
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      path: `/internal/v1/eligibility?${query.toString()}`,
      schema: ordersEligibilityResponse,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind !== "ok") throw new AppError("E_UPSTREAM");
    return result.data.eligible;
  }
}
