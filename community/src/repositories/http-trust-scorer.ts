import type { ScoreDecision, Scorer } from "../domain/ports.js";
import { textScoreResponse } from "../domain/schemas.js";
import { callService, defaultTimeoutMs } from "./service-call.js";

export interface TrustScorerOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

const maxReasonLength = 60;

/**
 * Scores a message or review text with trust (POST /v1/text/score, community_to_trust token, 2000 ms). A failure
 * of any kind throws, and the service then keeps the item held with reason trust_unavailable (NF-ZT-05).
 */
export class HttpTrustScorer implements Scorer {
  constructor(private readonly options: TrustScorerOptions) {}

  async score(input: { context: "message" | "review"; text: string; stars?: number }): Promise<ScoreDecision> {
    const result = await callService({
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      path: "/v1/text/score",
      method: "POST",
      body: { context: input.context, text: input.text, ...(input.stars === undefined ? {} : { stars: input.stars }) },
      schema: textScoreResponse,
      timeoutMs: defaultTimeoutMs,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind !== "ok") throw new Error("trust is not available");
    const { decision, reason, sentiment, disagreement } = result.data;
    const extra = { ...(sentiment === undefined ? {} : { sentiment }), ...(disagreement === undefined ? {} : { disagreement }) };
    if (decision === "allow") return { status: "published", holdReason: null, ...extra };
    return { status: decision === "flag" ? "held" : "blocked", holdReason: reason.slice(0, maxReasonLength), ...extra };
  }
}
