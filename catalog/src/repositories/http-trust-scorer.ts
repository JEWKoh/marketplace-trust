import type { ScoreDecision, Scorer } from "../domain/ports.js";
import { textScoreResponse } from "../domain/schemas.js";
import { callService, defaultTimeoutMs } from "./service-call.js";

export interface TrustScorerOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

const rank = { allow: 0, flag: 1, block: 2 } as const;
const maxReasonLength = 60;

/**
 * Scores listing text with trust (POST /v1/text/score, catalog_to_trust token, 2000 ms). Title and description
 * are two requests so that no text is cut to fit the 2000 character cap. The worse answer wins. A failure of
 * any kind throws, and the service then keeps the listing held with reason trust_unavailable (NF-ZT-05).
 */
export class HttpTrustScorer implements Scorer {
  constructor(private readonly options: TrustScorerOptions) {}

  async score(input: { title: string; description: string }): Promise<ScoreDecision> {
    const answers = await Promise.all([this.ask(input.title), this.ask(input.description)]);
    const worst = answers.reduce((a, b) => (rank[b.decision] > rank[a.decision] ? b : a));
    if (worst.decision === "allow") return { status: "published", holdReason: null };
    return { status: worst.decision === "flag" ? "held" : "blocked", holdReason: worst.reason.slice(0, maxReasonLength) };
  }

  private async ask(text: string): Promise<{ decision: "allow" | "flag" | "block"; reason: string }> {
    const result = await callService({
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      path: "/v1/text/score",
      method: "POST",
      body: { context: "listing", text },
      schema: textScoreResponse,
      timeoutMs: defaultTimeoutMs,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind !== "ok") throw new Error("trust is not available");
    return { decision: result.data.decision, reason: result.data.reason };
  }
}
