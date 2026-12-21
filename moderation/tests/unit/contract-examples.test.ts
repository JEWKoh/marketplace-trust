import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { decisionRequest, pageQuery, queueItemView, submitRequest } from "../../src/domain/schemas.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

type Examples = { request?: unknown[]; response?: unknown[] };

const examplesDir = path.join(repoRoot, "contracts", "moderation", "examples");
const read = (name: string, kind: "valid" | "invalid"): Examples => JSON.parse(fs.readFileSync(path.join(examplesDir, `${name}.${kind}.json`), "utf8")) as Examples;

// The service keeps its own schemas (contracts/ is outside its rootDir), so the same example files run through
// both (NF-CON-01).
const requestSchemas: Record<string, ZodType> = {
  "queue-submit": submitRequest,
  "queue-list": pageQuery,
  "queue-decision": decisionRequest,
  audit: pageQuery,
};

describe("contract examples (NF-CON-01)", () => {
  it("NF-CON-01: [moderation] every valid request example passes the service schema and every invalid one is refused", () => {
    for (const [name, schema] of Object.entries(requestSchemas)) {
      const valid = read(name, "valid").request ?? [];
      const invalid = read(name, "invalid").request ?? [];
      expect(valid.length, name).toBeGreaterThan(0);
      expect(invalid.length, name).toBeGreaterThan(0);
      for (const example of valid) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(true);
      for (const example of invalid) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(false);
    }
  });

  it("NF-CON-01: [moderation] the queue item examples pass the item schema of the service", () => {
    const valid = (read("queue-submit", "valid").response ?? []).concat(read("queue-decision", "valid").response ?? []);
    expect(valid.length).toBeGreaterThan(0);
    for (const example of valid) expect(queueItemView.safeParse(example).success, JSON.stringify(example)).toBe(true);
    const invalid = (read("queue-submit", "invalid").response ?? []).concat(read("queue-decision", "invalid").response ?? []);
    for (const example of invalid) expect(queueItemView.safeParse(example).success, JSON.stringify(example)).toBe(false);
  });
});
