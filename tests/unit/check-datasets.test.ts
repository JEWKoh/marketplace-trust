import { describe, expect, it } from "vitest";
import { checkActionsPinned, checkNoMergeOrPush, checkNoSecretsOrDeploy, checkPermissions } from "../../scripts/check-workflows.mjs";
import { EXPECTED, compareDataset, formatTable, parseHfPayloads, parseUciPayload, runComparison } from "../../scripts/check-datasets.mjs";
import { readRepoFile } from "../helpers/repo-root.js";

const injections = EXPECTED.find((d: { id: string }) => d.id === "deepset/prompt-injections");
if (!injections) throw new Error("fixture dataset missing");

const good = { license: "apache-2.0", rows: { train: 546, test: 116 }, urlStatus: 200 };

describe("dataset re-check (START step 4, DATA.md)", () => {
  it("T-TRU-091 matching licence, rows and source pass", () => {
    expect(compareDataset(injections, good)).toEqual({ ok: true, differences: [] });
  });

  it("T-TRU-091 the licence is compared without case and punctuation", () => {
    expect(compareDataset(injections, { ...good, license: "Apache-2.0" }).ok).toBe(true);
  });

  it("T-TRU-092 a different licence is a difference", () => {
    const result = compareDataset(injections, { ...good, license: "cc-by-nc-4.0" });
    expect(result.ok).toBe(false);
    expect(result.differences.join(" ")).toMatch(/licence/);
    expect(compareDataset(injections, { ...good, license: null }).ok).toBe(false);
  });

  it("T-TRU-093 a different row count or a missing split is a difference", () => {
    const changed = compareDataset(injections, { ...good, rows: { train: 600, test: 116 } });
    expect(changed.ok).toBe(false);
    expect(changed.differences.join(" ")).toMatch(/train/);
    const missing = compareDataset(injections, { ...good, rows: { train: 546 } });
    expect(missing.differences.join(" ")).toMatch(/test/);
  });

  it("T-TRU-094 a source URL that answers with an error is a difference", () => {
    const result = compareDataset(injections, { ...good, urlStatus: 404 });
    expect(result.ok).toBe(false);
    expect(result.differences.join(" ")).toMatch(/source/);
  });

  it("T-TRU-091 Hugging Face payloads are parsed into licence and rows", () => {
    const parsed = parseHfPayloads(
      { cardData: { license: "cc0-1.0" } },
      { size: { splits: [{ split: "train", num_rows: 10 }, { split: "test", num_rows: 2 }] } },
    );
    expect(parsed).toEqual({ license: "cc0-1.0", rows: { train: 10, test: 2 } });
    expect(parseHfPayloads({}, {})).toEqual({ license: null, rows: {} });
  });

  it("T-TRU-091 the UCI payload is parsed into licence and rows", () => {
    const parsed = parseUciPayload({ data: { num_instances: 5574, license: "CC BY 4.0" } });
    expect(parsed).toEqual({ license: "CC BY 4.0", rows: { all: 5574 } });
    expect(parseUciPayload({})).toEqual({ license: null, rows: {} });
  });

  it("T-TRU-091 every claim of DATA.md is listed and the table shows ok or DIFF", () => {
    expect(EXPECTED.map((d: { id: string }) => d.id)).toEqual([
      "deepset/prompt-injections",
      "fancyzhx/amazon_polarity",
      "google/civil_comments",
      "uci/228",
    ]);
    const results = runComparison(new Map([["deepset/prompt-injections", good]]));
    expect(results).toHaveLength(4);
    const table = formatTable(results);
    expect(table).toMatch(/deepset\/prompt-injections\s+\|\s+ok/);
    expect(table).toMatch(/uci\/228\s+\|\s+DIFF/);
  });

  it("T-TRU-095 the workflow is manual, read-only and changes nothing", () => {
    const text = readRepoFile(".github/workflows/datasets-check.yml");
    const files = [{ path: ".github/workflows/datasets-check.yml", text }];
    expect(text).toMatch(/^on:\s*\n\s+workflow_dispatch:/m);
    expect(text).toMatch(/node scripts\/check-datasets\.mjs/);
    expect(checkActionsPinned(files).ok).toBe(true);
    expect(checkPermissions(files).ok).toBe(true);
    expect(checkNoSecretsOrDeploy(files).ok).toBe(true);
    expect(checkNoMergeOrPush(files).ok).toBe(true);
  });
});
