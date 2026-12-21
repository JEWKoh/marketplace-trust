import type { ScoreDecision, Scorer } from "../../src/domain/ports.js";

const pPositive = { positive: 0.93, mixed: 0.5, negative: 0.08 } as const;

/**
 * A fake of trust for reviews. The text decides: HOLD is flagged, BLOCK is blocked, NEGATIVE and MIXED give those
 * labels and anything else is positive. MISMATCH adds the disagreement flag.
 */
export const bySentiment: Scorer = {
  score: async (input): Promise<ScoreDecision> => {
    if (input.text.includes("BLOCK")) return { status: "blocked", holdReason: "toxicity_model" };
    if (input.text.includes("HOLD")) return { status: "held", holdReason: "spam_model" };
    const label = input.text.includes("NEGATIVE") ? "negative" : input.text.includes("MIXED") ? "mixed" : "positive";
    return {
      status: "published",
      holdReason: null,
      sentiment: { label, pPositive: pPositive[label] },
      ...(input.text.includes("MISMATCH") ? { disagreement: true } : {}),
    };
  },
};
