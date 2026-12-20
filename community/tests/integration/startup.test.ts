import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { catalogTokenVariable, communityTokenVariables, identityTokenVariable, loadConfig, moderationTokenVariable, ordersTokenVariable, trustTokenVariable } from "../../src/config/env.js";
import { main } from "../../src/main.js";
import { listen } from "../../src/server.js";
import { buildTestApp } from "../helpers/test-app.js";
import { validEnv } from "../helpers/env.js";

function io() {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { out: (l: string) => out.push(l), err: (l: string) => err.push(l) } };
}

describe("startup fails closed (NF-ZT-06)", () => {
  it("T-ZT-011: [community] a missing token stops the start with code 1 and names the variable", async () => {
    for (const name of [...communityTokenVariables, identityTokenVariable, catalogTokenVariable, ordersTokenVariable, trustTokenVariable, moderationTokenVariable]) {
      const env = validEnv();
      delete env[name];
      const sink = io();
      const result = await main(env, sink.io);
      expect(result.code, name).toBe(1);
      expect(result.server).toBeUndefined();
      expect(sink.err.join("\n")).toContain(name);
    }
  });

  it("T-ZT-012: [community] a short token stops the start with code 1 and the value is not printed", async () => {
    const env = validEnv();
    env["TOKEN_MODERATION_TO_COMMUNITY"] = "short-token-value";
    const sink = io();
    const result = await main(env, sink.io);
    expect(result.code).toBe(1);
    expect(sink.err.join("\n")).toContain("TOKEN_MODERATION_TO_COMMUNITY");
    expect(sink.err.join("\n")).not.toContain("short-token-value");
  });
});

describe("listening address (NF-SEC-17)", () => {
  it("T-SEC-032: [community] the service binds to 127.0.0.1", async () => {
    const config = loadConfig(validEnv());
    expect(config.host).toBe("127.0.0.1");
    const t = buildTestApp();
    const server = await listen(t.app, { host: config.host, port: 0 });
    try {
      expect((server.address() as AddressInfo).address).toBe("127.0.0.1");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
