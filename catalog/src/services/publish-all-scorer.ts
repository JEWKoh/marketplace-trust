import type { ScoreDecision, Scorer } from "../domain/ports.js";

/**
 * The temporary scorer of Part 3: trust does not exist yet, so every listing is published (D-25).
 * K-5.5.2 deletes this file and wires the trust and moderation clients. There is no switch between the two.
 */
export class PublishAllScorer implements Scorer {
  async score(): Promise<ScoreDecision> {
    return { status: "published", holdReason: null };
  }
}
