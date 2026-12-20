import type { ScoreDecision, Scorer } from "../domain/ports.js";

/**
 * The temporary scorer of Part 4: fraud scoring does not exist yet, so every order is confirmed (D-25).
 * K-8.4.2 deletes this file and wires the trust and moderation clients. There is no switch between the two.
 */
export class PublishAllScorer implements Scorer {
  async score(): Promise<ScoreDecision> {
    return { status: "published", holdReason: null };
  }
}
