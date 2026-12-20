import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { pictureKeys } from "../../../contracts/catalog/listing-fields.js";
import { pictureKeys as servedKeys } from "../../src/domain/pictures.js";
import { createListingRequest, emptyRequest, listingQuery, pageQuery, statusChangeRequest, updateListingRequest } from "../../src/domain/schemas.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

type Examples = { request?: unknown[] };

const examplesDir = path.join(repoRoot, "contracts", "catalog", "examples");
const read = (name: string, kind: "valid" | "invalid"): unknown[] => (JSON.parse(fs.readFileSync(path.join(examplesDir, `${name}.${kind}.json`), "utf8")) as Examples).request ?? [];

// The service keeps its own request schemas (contracts/ is outside its rootDir), so the same example
// files run through both (NF-CON-01).
const requestSchemas: Record<string, ZodType> = {
  "listing-create": createListingRequest,
  "listing-update": updateListingRequest,
  "listing-archive": emptyRequest,
  "listing-status": statusChangeRequest,
  "listings-search": listingQuery,
  "seller-listings": pageQuery,
  "me-listings": pageQuery,
};

describe("contract examples (NF-CON-01)", () => {
  it("NF-CON-01: [catalog] every valid request example passes the service schema and every invalid one is refused", () => {
    for (const [name, schema] of Object.entries(requestSchemas)) {
      const valid = read(name, "valid");
      const invalid = read(name, "invalid");
      expect(valid.length, name).toBeGreaterThan(0);
      expect(invalid.length, name).toBeGreaterThan(0);
      for (const example of valid) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(true);
      for (const example of invalid) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(false);
    }
  });

  it("NF-CON-01: [catalog] the picture keys served match the contract", () => {
    expect([...servedKeys]).toEqual([...pictureKeys]);
  });
});
