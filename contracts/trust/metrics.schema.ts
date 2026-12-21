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

const count = z.number().int().min(0);
const probability = z.number().min(0).max(1);

const costRow = z.strictObject({
  threshold: probability,
  false_positives: count,
  false_negatives: count,
  total_cost: count,
});
const costTable = z.array(costRow).length(19);

const fraudTestResult = z.strictObject({
  threshold: probability,
  false_positives: count,
  false_negatives: count,
  total_cost: count,
  precision: probability,
  recall: probability,
  f1: probability,
  hold_nothing_cost: count,
  hold_everything_cost: count,
});

// The decision tree of the fraud model (D-93): depth 2 to 6, at least 50 training rows per leaf, and the validation cost of every depth tried.
const treeDepth = z.number().int().min(2).max(6);
const fraudModelInfo = z.strictObject({
  type: z.literal("decision_tree"),
  max_depth: treeDepth,
  min_samples_leaf: z.number().int().min(50),
  depth_search: z
    .array(z.strictObject({ max_depth: treeDepth, chosen_threshold: probability, validation_cost: count }))
    .length(5),
});

const fraudReport = z.strictObject({
  seed: z.literal(42),
  rows: z.number().int().min(1),
  fraud_rate: probability,
  split: z.strictObject({ train: z.number().int().min(1), validation: z.number().int().min(1), test: z.number().int().min(1) }),
  fraud_share: z.strictObject({ train: probability, validation: probability, test: probability }),
  costs: z.strictObject({ missed_fraud: z.number().int().min(1), held_genuine: z.number().int().min(1) }),
  cost_table: costTable,
  chosen_threshold: probability,
  block_threshold: probability,
  model: fraudModelInfo,
  test: fraudTestResult,
  balanced_variant: z.strictObject({
    class_weight: z.literal("balanced"),
    cost_table: costTable,
    chosen_threshold: probability,
    test: fraudTestResult,
  }),
  parity: z.strictObject({
    rows: z.number().int().min(1),
    max_abs_diff: z.number().min(0),
    tolerance: z.number().min(0),
    passed: z.boolean(),
  }),
});

/**
 * metrics.json, written by the training pipeline (F-TRU-10, NF-ML-01). It is a file, not an HTTP body,
 * and uses `responseSchema` only so that the contract example test picks it up. Every model keeps its
 * entry, also when it does not beat its baseline. The optional `fraud` part (Part 8, F-TRU-13) holds the
 * model (decision tree depth and the depth search), the split, the cost table, the chosen threshold, the baseline costs and the balanced-weight variant.
 */
export const responseSchema = z.strictObject({
  seed: z.literal(42),
  models: z.array(modelEntry).min(1),
  fraud: fraudReport.optional(),
});
