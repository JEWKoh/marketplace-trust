import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { createOrderRequest, eligibilityQuery, orderStatusRequest, pageQuery } from "../../src/domain/schemas.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

type Examples = { request?: unknown[]; response?: unknown[] };

const read = (service: string, name: string, kind: "valid" | "invalid"): Examples =>
  JSON.parse(fs.readFileSync(path.join(repoRoot, "contracts", service, "examples", `${name}.${kind}.json`), "utf8")) as Examples;

// The service keeps its own request schemas (contracts/ is outside its rootDir), so the same example
// files run through both (NF-CON-01).
const requestSchemas: Record<string, ZodType> = {
  "order-create": createOrderRequest,
  "orders-list": pageQuery,
  "seller-orders": pageQuery,
  eligibility: eligibilityQuery,
  "order-status": orderStatusRequest,
};

describe("contract examples (NF-CON-01)", () => {
  it("NF-CON-01: [orders] every valid request example passes the service schema and every invalid one is refused", () => {
    for (const [name, schema] of Object.entries(requestSchemas)) {
      const valid = read("orders", name, "valid").request ?? [];
      const invalid = read("orders", name, "invalid").request ?? [];
      expect(valid.length, name).toBeGreaterThan(0);
      expect(invalid.length, name).toBeGreaterThan(0);
      for (const example of valid) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(true);
      for (const example of invalid) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(false);
    }
  });

  it("NF-CON-01: [orders] the catalog internal listing examples pass the schema orders uses to read catalog", async () => {
    const { catalogListingResponse } = await import("../../src/domain/schemas.js");
    const valid = read("catalog", "internal-listing", "valid").response ?? [];
    const invalid = read("catalog", "internal-listing", "invalid").response ?? [];
    expect(valid.length).toBeGreaterThan(0);
    for (const example of valid) expect(catalogListingResponse.safeParse(example).success, JSON.stringify(example)).toBe(true);
    for (const example of invalid) expect(catalogListingResponse.safeParse(example).success, JSON.stringify(example)).toBe(false);
  });

  it("NF-CON-01: [orders] the session and user examples pass the schemas orders uses to read identity", async () => {
    const { sessionResolveResponse, userByIdResponse, userLookupResponse } = await import("../../src/domain/schemas.js");
    const checks: [string, ZodType][] = [
      ["session-resolve", sessionResolveResponse],
      ["user-by-id", userByIdResponse],
      ["user-lookup", userLookupResponse],
    ];
    for (const [name, schema] of checks) {
      for (const example of read("identity", name, "valid").response ?? []) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(true);
      for (const example of read("identity", name, "invalid").response ?? []) expect(schema.safeParse(example).success, `${name} ${JSON.stringify(example)}`).toBe(false);
    }
  });
});
