import { describe, expect, it } from "vitest";
import { readRepoFile } from "../helpers/repo-root.js";

const services = ["identity", "catalog", "community", "orders", "moderation"];

describe("db/setup.sql read as text (NF-DAT-01)", () => {
  const sql = readRepoFile("db/setup.sql");

  it("T-DAT-002 the script creates five schemas and five roles, each schema owned by its role", () => {
    for (const service of services) {
      expect(sql, service).toMatch(new RegExp(`CREATE SCHEMA IF NOT EXISTS ${service} AUTHORIZATION ${service}_svc;`));
      expect(sql, service).toMatch(new RegExp(`CREATE ROLE ${service}_svc LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE`));
      expect(sql, service).toMatch(new RegExp(`REVOKE ALL ON SCHEMA ${service} FROM PUBLIC;`));
    }
    expect([...sql.matchAll(/CREATE SCHEMA/g)]).toHaveLength(5);
    expect([...sql.matchAll(/CREATE ROLE/g)]).toHaveLength(5);
  });

  it("T-DAT-001 passwords come from psql variables, no role is given rights on another schema", () => {
    for (const service of services) {
      expect(sql, service).toContain(`PASSWORD :'${service}_password'`);
    }
    expect(sql).not.toMatch(/PASSWORD\s+'/);
    expect(sql).not.toMatch(/\bGRANT\b/i);
    expect(sql).not.toMatch(/\bSUPERUSER\b(?<!NOSUPERUSER)/);
  });
});
