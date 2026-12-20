import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  callers,
  catalogTokenVariable,
  communityTokenVariables,
  ConfigError,
  identityTokenVariable,
  loadConfig,
  moderationTokenVariable,
  ordersTokenVariable,
  trustTokenVariable,
} from "../../src/config/env.js";
import { clientIpOf } from "../../src/routes/client-ip.js";
import { readRepoFile, repoRoot } from "../../../tests/helpers/repo-root.js";
import { validEnv } from "../helpers/env.js";

function tokenRow(): { sends: string[]; receives: string[] } {
  const spec = readRepoFile("SPEC.md");
  const row = spec.split("\n").find((line) => line.startsWith("| community | `TOKEN")) ?? "";
  const cells = row.split("|").map((cell) => cell.trim());
  const names = (cell: string | undefined): string[] => [...(cell ?? "").matchAll(/`(TOKEN_[A-Z]+_TO_[A-Z]+)`/g)].map((m) => m[1] ?? "");
  return { sends: names(cells[2]), receives: names(cells[3]) };
}

function listSource(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listSource(full, found);
    else if (entry.name.endsWith(".ts")) found.push(full);
  }
  return found;
}

const sendVariables = [identityTokenVariable, catalogTokenVariable, ordersTokenVariable, trustTokenVariable, moderationTokenVariable];

describe("tokens and configuration (NF-ZT-02, NF-ZT-06)", () => {
  it("T-ZT-004: [community] the service holds only the tokens SPEC.md lists for it", () => {
    const row = tokenRow();
    expect(row.receives).toHaveLength(2);
    expect(row.sends).toHaveLength(5);
    expect([...communityTokenVariables].sort()).toEqual([...row.receives].sort());
    expect([...sendVariables].sort()).toEqual([...row.sends].sort());
    expect(callers).toEqual(["web", "moderation"]);
    const used = new Set<string>();
    for (const file of listSource(path.join(repoRoot, "community", "src"))) {
      for (const match of fs.readFileSync(file, "utf8").matchAll(/TOKEN_[A-Z]+_TO_[A-Z]+/g)) used.add(match[0]);
    }
    const allowed = new Set([...row.sends, ...row.receives]);
    expect([...used].filter((name) => !allowed.has(name))).toEqual([]);
    const config = loadConfig(validEnv());
    expect(Object.keys(config.tokens).sort()).toEqual([...callers].sort());
  });

  it("T-ZT-011: [community] a missing variable is named and no value is in the message", () => {
    const names = [...communityTokenVariables, ...sendVariables, "DATABASE_URL", "IDENTITY_URL", "CATALOG_URL", "ORDERS_URL", "TRUST_URL", "MODERATION_URL"];
    for (const name of names) {
      const env = validEnv();
      delete env[name];
      let error: unknown;
      try {
        loadConfig(env);
      } catch (caught) {
        error = caught;
      }
      expect(error, name).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).variable).toBe(name);
      for (const value of Object.values(env)) expect((error as Error).message).not.toContain(String(value));
    }
  });

  it("T-ZT-012: [community] a token shorter than 32 characters or a repeated token is refused", () => {
    const env = validEnv();
    env["TOKEN_WEB_TO_COMMUNITY"] = "x".repeat(31);
    expect(() => loadConfig(env)).toThrow(/TOKEN_WEB_TO_COMMUNITY/);
    env["TOKEN_WEB_TO_COMMUNITY"] = "x".repeat(32);
    expect(() => loadConfig(env)).not.toThrow();
    env["TOKEN_MODERATION_TO_COMMUNITY"] = "x".repeat(32);
    expect(() => loadConfig(env)).toThrow(/TOKEN_MODERATION_TO_COMMUNITY/);
    const short = validEnv();
    short["TOKEN_COMMUNITY_TO_TRUST"] = "short";
    expect(() => loadConfig(short)).toThrow(/TOKEN_COMMUNITY_TO_TRUST/);
    const same = validEnv();
    same["TOKEN_COMMUNITY_TO_CATALOG"] = same["TOKEN_COMMUNITY_TO_ORDERS"];
    expect(() => loadConfig(same)).toThrow(/TOKEN_COMMUNITY_TO_CATALOG|TOKEN_COMMUNITY_TO_ORDERS/);
    const sameAsIncoming = validEnv();
    sameAsIncoming["TOKEN_COMMUNITY_TO_MODERATION"] = sameAsIncoming["TOKEN_WEB_TO_COMMUNITY"];
    expect(() => loadConfig(sameAsIncoming)).toThrow(/TOKEN_COMMUNITY_TO_MODERATION|TOKEN_WEB_TO_COMMUNITY/);
  });

  it("T-ZT-012: [community] a bad service URL and a foreign host are refused", () => {
    for (const name of ["IDENTITY_URL", "CATALOG_URL", "ORDERS_URL", "TRUST_URL", "MODERATION_URL"]) {
      expect(() => loadConfig({ ...validEnv(), [name]: "not a url" }), name).toThrow(new RegExp(name));
    }
    expect(() => loadConfig({ ...validEnv(), HOST: "0.0.0.0" })).toThrow(/HOST/);
    expect(loadConfig({ ...validEnv(), HOST: undefined }).host).toBe("127.0.0.1");
    expect(loadConfig(validEnv()).port).toBe(4003);
  });
});

describe("client address (NF-SEC-04)", () => {
  it("T-SEC-008: [community] X-Client-Ip counts only from web and only when it is an address", () => {
    expect(clientIpOf("web", "203.0.113.7", "127.0.0.1")).toBe("203.0.113.7");
    expect(clientIpOf("web", "2001:db8::1", "127.0.0.1")).toBe("2001:db8::1");
    expect(clientIpOf("moderation", "203.0.113.7", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", "not an address", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, undefined)).toBe("unknown");
  });
});
