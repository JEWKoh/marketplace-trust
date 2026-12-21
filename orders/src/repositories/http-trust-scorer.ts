import type { ScoreDecision, ScoreInput, Scorer } from "../domain/ports.js";
import { orderScoreResponse } from "../domain/schemas.js";
import { callService, defaultTimeoutMs } from "./service-call.js";

export interface TrustScorerOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

const maxReasonLength = 60;

/**
 * Scores an order with trust (POST /v1/orders/score, orders_to_trust token, 2000 ms). Only the seven numbers of the
 * contract are sent: no address, no name, no text. A failure of any kind throws, and the service then keeps the order
 * held with reason trust_unavailable (NF-ZT-05).
 */
export class HttpTrustScorer implements Scorer {
  constructor(private readonly options: TrustScorerOptions) {}

  async score(input: ScoreInput): Promise<ScoreDecision> {
    const result = await callService({
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      path: "/v1/orders/score",
      method: "POST",
      body: {
        order_total_cents: input.totalCents,
        item_count: input.itemCount,
        max_quantity: input.maxQuantity,
        account_age_days: input.accountAgeDays,
        orders_last_24h: input.ordersLast24h,
        hour_utc: input.hourUtc,
        country_changed: input.countryChanged,
      },
      schema: orderScoreResponse,
      timeoutMs: defaultTimeoutMs,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind !== "ok") throw new Error("trust is not available");
    const { decision, reason, score } = result.data;
    if (decision === "allow") return { status: "published", holdReason: null, fraudScore: score };
    return { status: decision === "flag" ? "held" : "blocked", holdReason: reason.slice(0, maxReasonLength), fraudScore: score };
  }
}
