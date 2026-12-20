import { describe, expect, it } from "vitest";
import { callers, ConfigError, identityTokenVariables, loadConfig, loadSeedPassword } from "../../src/config/env.js";
import { clientIpOf } from "../../src/routes/client-ip.js";
import { readRepoFile } from "../../../tests/helpers/repo-root.js";
import { validEnv } from "../helpers/env.js";

describe("tokens and configuration (NF-ZT-02, NF-ZT-06)", () => {
  it("T-ZT-004: [identity] the service holds only the tokens SPEC.md lists for it", () => {
    const spec = readRepoFile("SPEC.md");
    const row = spec.split("\n").find((line) => line.startsWith("| identity | none |")) ?? "";
    const listed = [...row.matchAll(/`(TOKEN_[A-Z]+_TO_[A-Z]+)`/g)].map((m) => m[1]).sort();
    expect(listed).toHaveLength(5);
    expect([...identityTokenVariables].sort()).toEqual(listed);
    expect(callers).toEqual(["web", "catalog", "community", "orders", "moderation"]);
    const config = loadConfig(validEnv());
    expect(Object.keys(config.tokens).sort()).toEqual([...callers].sort());
  });

  it("T-ZT-011: [identity] a missing variable is named and no value is in the message", () => {
    const env = validEnv();
    delete env["TOKEN_ORDERS_TO_IDENTITY"];
    let error: unknown;
    try {
      loadConfig(env);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).variable).toBe("TOKEN_ORDERS_TO_IDENTITY");
    expect((error as ConfigError).message).toContain("TOKEN_ORDERS_TO_IDENTITY");
    for (const value of Object.values(env)) expect((error as Error).message).not.toContain(String(value));
  });

  it("T-ZT-012: [identity] a token shorter than 32 characters is refused", () => {
    const env = validEnv();
    env["TOKEN_WEB_TO_IDENTITY"] = "x".repeat(31);
    expect(() => loadConfig(env)).toThrow(/TOKEN_WEB_TO_IDENTITY/);
    env["TOKEN_WEB_TO_IDENTITY"] = "x".repeat(32);
    expect(() => loadConfig(env)).not.toThrow();
  });

  it("T-ZT-012: [identity] a short secret, a bad origin and a foreign host are refused", () => {
    expect(() => loadConfig({ ...validEnv(), BETTER_AUTH_SECRET: "short" })).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => loadConfig({ ...validEnv(), WEB_ORIGIN: "not a url" })).toThrow(/WEB_ORIGIN/);
    expect(() => loadConfig({ ...validEnv(), DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ ...validEnv(), HOST: "0.0.0.0" })).toThrow(/HOST/);
    expect(loadConfig({ ...validEnv(), HOST: undefined }).host).toBe("127.0.0.1");
  });

  it("T-SEC-022: [identity] the seed password must be set and at least 12 characters", () => {
    expect(() => loadSeedPassword({})).toThrow(/SEED_PASSWORD/);
    expect(() => loadSeedPassword({ SEED_PASSWORD: "elevenchars" })).toThrow(/SEED_PASSWORD/);
    expect(loadSeedPassword({ SEED_PASSWORD: "twelve-chars" })).toBe("twelve-chars");
  });
});

describe("client address (NF-SEC-04)", () => {
  it("T-SEC-008: [identity] X-Client-Ip counts only from web and only when it is an address", () => {
    expect(clientIpOf("web", "203.0.113.7", "127.0.0.1")).toBe("203.0.113.7");
    expect(clientIpOf("web", "2001:db8::1", "127.0.0.1")).toBe("2001:db8::1");
    expect(clientIpOf("catalog", "203.0.113.7", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", "not an address", "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, "127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpOf("web", undefined, undefined)).toBe("unknown");
  });
});
