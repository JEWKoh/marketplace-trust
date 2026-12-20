import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { repoRoot } from "../helpers/repo-root.js";

// Layout (SPEC.md section 5.1): contracts/<service>/<endpoint>.schema.ts exports requestSchema
// and/or responseSchema. contracts/<service>/examples/<endpoint>.valid.json and .invalid.json
// hold { "request": [...], "response": [...] } with the examples for each exported schema.
type Kind = "request" | "response";
type ExampleFile = Partial<Record<Kind, unknown[]>>;

const contractsDir = path.join(repoRoot, "contracts");
const kinds: Kind[] = ["request", "response"];

interface Endpoint {
  name: string;
  schemas: Partial<Record<Kind, ZodType>>;
  valid: ExampleFile;
  invalid: ExampleFile;
}

async function loadEndpoints(): Promise<Endpoint[]> {
  const endpoints: Endpoint[] = [];
  for (const service of fs.readdirSync(contractsDir, { withFileTypes: true })) {
    if (!service.isDirectory()) continue;
    const serviceDir = path.join(contractsDir, service.name);
    for (const file of fs.readdirSync(serviceDir)) {
      if (!file.endsWith(".schema.ts")) continue;
      const endpoint = file.replace(/\.schema\.ts$/, "");
      const module = (await import(pathToFileURL(path.join(serviceDir, file)).href)) as Partial<
        Record<`${Kind}Schema`, ZodType>
      >;
      const schemas: Partial<Record<Kind, ZodType>> = {};
      if (module.requestSchema) schemas.request = module.requestSchema;
      if (module.responseSchema) schemas.response = module.responseSchema;
      const read = (suffix: string): ExampleFile =>
        JSON.parse(
          fs.readFileSync(path.join(serviceDir, "examples", `${endpoint}.${suffix}.json`), "utf8"),
        ) as ExampleFile;
      endpoints.push({
        name: `${service.name}/${endpoint}`,
        schemas,
        valid: read("valid"),
        invalid: read("invalid"),
      });
    }
  }
  return endpoints;
}

describe("contract examples (NF-CON-01)", () => {
  it("T-CON-001 every valid example passes its schema", async () => {
    const endpoints = await loadEndpoints();
    expect(endpoints.length).toBeGreaterThanOrEqual(5);
    for (const endpoint of endpoints) {
      for (const kind of kinds) {
        const schema = endpoint.schemas[kind];
        if (!schema) continue;
        const examples = endpoint.valid[kind] ?? [];
        expect(examples.length, `${endpoint.name} ${kind} has valid examples`).toBeGreaterThan(0);
        for (const example of examples) {
          const result = schema.safeParse(example);
          expect(result.success, `${endpoint.name} ${kind}: ${JSON.stringify(example)}`).toBe(true);
        }
      }
    }
  });

  it("T-CON-002 every invalid example is rejected", async () => {
    const endpoints = await loadEndpoints();
    for (const endpoint of endpoints) {
      for (const kind of kinds) {
        const schema = endpoint.schemas[kind];
        if (!schema) continue;
        const examples = endpoint.invalid[kind] ?? [];
        expect(examples.length, `${endpoint.name} ${kind} has invalid examples`).toBeGreaterThan(0);
        for (const example of examples) {
          const result = schema.safeParse(example);
          expect(result.success, `${endpoint.name} ${kind}: ${JSON.stringify(example)}`).toBe(false);
        }
      }
    }
  });
});
