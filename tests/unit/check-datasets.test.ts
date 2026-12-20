import { describe, expect, it } from "vitest";
import { checkActionsPinned, checkNoMergeOrPush, checkNoSecretsOrDeploy, checkPermissions } from "../../scripts/check-workflows.mjs";
import { EXPECTED, compareDataset, describeLicenceKeys, describePageLicenceMissing, formatTable, parseHfPayloads, parseUciPageLicence, parseUciPayload, runComparison } from "../../scripts/check-datasets.mjs";
import { readRepoFile } from "../helpers/repo-root.js";

const injections = EXPECTED.find((d: { id: string }) => d.id === "deepset/prompt-injections");
if (!injections) throw new Error("fixture dataset missing");

const uci = EXPECTED.find((d: { id: string }) => d.id === "uci/228");
if (!uci) throw new Error("fixture dataset missing");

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

describe("licence shapes of the live responses (K-5.2.1)", () => {
  const size = { size: { splits: [{ split: "train", num_rows: 10 }] } };

  it("T-TRU-096 (a) a Hugging Face cardData.license string is the licence", () => {
    expect(parseHfPayloads({ cardData: { license: "apache-2.0" } }, size).license).toBe("apache-2.0");
  });

  it("T-TRU-096 (b) a one-entry cardData.license array uses its entry, several entries are all reported", () => {
    expect(parseHfPayloads({ cardData: { license: ["apache-2.0"] } }, size).license).toBe("apache-2.0");
    const many = parseHfPayloads({ cardData: { license: ["apache-2.0", "mit"] } }, size).license;
    expect(many).toContain("apache-2.0");
    expect(many).toContain("mit");
    expect(compareDataset(injections, { ...good, license: many }).ok).toBe(false);
    expect(parseHfPayloads({ cardData: { license: [] } }, size).license).toBeNull();
  });

  it("T-TRU-096 (c) a missing cardData.license falls back to the license: tag", () => {
    const card = { cardData: {}, tags: ["task_categories:text-classification", "license:apache-2.0", "size_categories:n<1K"] };
    expect(parseHfPayloads(card, size).license).toBe("apache-2.0");
    expect(parseHfPayloads({ tags: ["language:en"] }, size).license).toBeNull();
  });

  it("T-TRU-096 (d) a UCI data.license string is the licence", () => {
    expect(parseUciPayload({ data: { num_instances: 5574, license: "CC BY 4.0" } }).license).toBe("CC BY 4.0");
  });

  it("T-TRU-096 (e) a UCI licence object uses its name or title string", () => {
    expect(parseUciPayload({ data: { license: { name: "CC BY 4.0" } } }).license).toBe("CC BY 4.0");
    expect(parseUciPayload({ data: { license: { title: "CC BY 4.0" } } }).license).toBe("CC BY 4.0");
    expect(parseUciPayload({ data: { license: { url: "x" } } }).license).toBeNull();
  });

  it("T-TRU-096 (f) a UCI payload with no licence gives null and stays a difference", () => {
    const parsed = parseUciPayload({ data: { num_instances: 5574 } });
    expect(parsed.license).toBeNull();
    expect(compareDataset(EXPECTED[3], { ...parsed, urlStatus: 200 }).ok).toBe(false);
  });

  it("T-TRU-096 a parsed licence is still compared strictly", () => {
    const parsed = parseHfPayloads({ cardData: { license: ["mit"] } }, size);
    expect(compareDataset(injections, { ...good, license: parsed.license }).ok).toBe(false);
  });

  it("T-TRU-096 the diagnostic lists top-level key names and licence-like keys only", () => {
    const line = describeLicenceKeys({ id: "secret-id", cardData: { licence_info: "odd", other: "hidden" }, ccBy: 1 });
    expect(line).toContain("id");
    expect(line).toContain("cardData");
    expect(line).toContain("cardData.licence_info");
    expect(line).toContain("odd");
    expect(line).toContain("ccBy");
    expect(line).not.toContain("secret-id");
    expect(line).not.toContain("hidden");
  });

  it("T-TRU-097 the UCI page sentence gives the licence CC BY 4.0", () => {
    const html = "<p>This dataset is licensed under a <a href='x'>Creative Commons Attribution 4.0 International (CC BY 4.0)</a> license.</p>";
    expect(parseUciPageLicence(html)).toBe("CC BY 4.0");
    expect(compareDataset(uci, { license: parseUciPageLicence(html), rows: { all: 5574 }, urlStatus: 200 }).ok).toBe(true);
  });

  it("T-TRU-097 a UCI page without a licence sentence gives null, which is a difference", () => {
    expect(parseUciPageLicence("<html><body>SMS Spam Collection</body></html>")).toBeNull();
    expect(parseUciPageLicence("")).toBeNull();
    expect(compareDataset(uci, { license: null, rows: { all: 5574 }, urlStatus: 200 }).ok).toBe(false);
  });

  it("T-TRU-097 a different UCI page licence is returned as it is and shows as a difference", () => {
    const html = "This dataset is licensed under a Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0) license.";
    expect(parseUciPageLicence(html)).toBe("CC BY-NC 4.0");
    const result = compareDataset(uci, { license: parseUciPageLicence(html), rows: { all: 5574 }, urlStatus: 200 });
    expect(result.ok).toBe(false);
    expect(result.differences.join(" ")).toMatch(/CC BY-NC 4.0/);
  });

  it("T-TRU-097 the page diagnostic says a manual check is needed and prints the HTML length and the CC BY flag", () => {
    expect(describePageLicenceMissing("<p>abc</p>")).toBe('licence not found in the page HTML: needs a manual check (HTML length 10, contains "CC BY": false)');
    expect(describePageLicenceMissing("x CC BY y")).toContain('contains "CC BY": true');
  });
});
