import { describe, expect, it } from "vitest";
import { runSeed } from "../../src/seed.js";
import { buildTestApp, webOrigin } from "../helpers/test-app.js";

const password = "seed-password-for-tests";

function seedWith(env: Record<string, string | undefined>, t = buildTestApp()) {
  const out: string[] = [];
  const err: string[] = [];
  const run = () => runSeed({ env, auth: t.gateway, users: t.users, webOrigin, out: (l) => out.push(l), err: (l) => err.push(l) });
  return { t, out, err, run };
}

describe("seed accounts (F-IDN-07)", () => {
  it("T-IDN-019: [identity] the seed creates 2 buyers, 4 sellers and 1 moderator", async () => {
    const { t, run } = seedWith({ SEED_PASSWORD: password });
    expect(await run()).toBe(0);
    expect(await t.users.countByRole()).toEqual({ buyer: 2, seller: 4, moderator: 1 });
    const emails = t.db.user.map((u) => String(u["email"]));
    expect(emails).toHaveLength(7);
    for (const email of emails) expect(email).toMatch(/@example\.test$/);
  });

  it("T-IDN-020: [identity] a second run leaves the count at 7", async () => {
    const { t, run } = seedWith({ SEED_PASSWORD: password });
    await run();
    expect(await run()).toBe(0);
    expect(t.db.user).toHaveLength(7);
    expect(t.db.account).toHaveLength(7);
    expect(await t.users.countByRole()).toEqual({ buyer: 2, seller: 4, moderator: 1 });
  });

  it("T-SEC-022: [identity] a missing or short SEED_PASSWORD exits with code 1 and creates nothing", async () => {
    for (const env of [{}, { SEED_PASSWORD: "short" }, { SEED_PASSWORD: "" }]) {
      const { t, err, run } = seedWith(env);
      expect(await run()).toBe(1);
      expect(t.db.user).toHaveLength(0);
      expect(err.join("\n")).toContain("SEED_PASSWORD");
    }
  });

  it("T-SEC-023: [identity] the password is not printed", async () => {
    const { out, err, run } = seedWith({ SEED_PASSWORD: password });
    await run();
    await run();
    expect(out.length).toBeGreaterThan(0);
    for (const line of [...out, ...err]) expect(line).not.toContain(password);
    const short = seedWith({ SEED_PASSWORD: "short-1" });
    await short.run();
    for (const line of [...short.out, ...short.err]) expect(line).not.toContain("short-1");
  });

  it("T-IDN-019: [identity] a seeded account can sign in", async () => {
    const { t, run } = seedWith({ SEED_PASSWORD: password });
    await run();
    const signedIn = await t.gateway.signIn({ email: "moderator1@example.test", password }, webOrigin);
    expect(signedIn.user.role).toBe("moderator");
  });
});
