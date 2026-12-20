import { z } from "zod";

const score = z.number().min(0).max(1);
const scores = z.strictObject({ precision: score, recall: score, f1: score });

const modelEntry = z
  .strictObject({
    name: z.string().min(1).max(40),
    dataset_files: z
      .array(z.string().regex(/^[A-Za-z0-9._-]{1,100}$/))
      .min(1),
    train_size: z.number().int().min(1),
    test_size: z.number().int().min(1),
    metrics: scores,
    baseline: scores,
    beats_baseline: z.boolean(),
    negative: z.boolean(),
  })
  .refine((entry) => entry.negative === !entry.beats_baseline, {
    message: "negative must be the opposite of beats_baseline",
  })
  .refine((entry) => entry.beats_baseline === entry.metrics.f1 > entry.baseline.f1, {
    message: "beats_baseline must say whether F1 is above the baseline F1",
  });

/**
 * metrics.json, written by the training pipeline (F-TRU-10, NF-ML-01). It is a file, not an HTTP body,
 * and uses `responseSchema` only so that the contract example test picks it up. Every model keeps its
 * entry, also when it does not beat its baseline. The fraud threshold table belongs to Part 8.
 */
export const responseSchema = z.strictObject({
  seed: z.literal(42),
  models: z.array(modelEntry).min(1),
});
