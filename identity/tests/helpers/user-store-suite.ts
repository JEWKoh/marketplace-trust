import { afterAll, describe, expect, it } from "vitest";
import { call, goodPassword, signUp, type Harness } from "./test-app.js";

export interface StoreUnderTest {
  harness: Harness;
  close: () => Promise<void>;
}

/**
 * One suite for the user store, run against the memory fake and against PostgreSQL (NF-COD-01).
 * Both must pass the same cases, so the fake cannot drift from the real store.
 */
export function userStoreSuite(name: string, open: () => Promise<StoreUnderTest>): void {
  describe(`user store: ${name}`, () => {
    let opened: StoreUnderTest | undefined;
    const store = async (): Promise<Harness> => {
      opened ??= await open();
      return opened.harness;
    };
    afterAll(async () => {
      await opened?.close();
    });

    it(`T-COD-002: [identity] ${name} stores, reads and changes accounts the same way`, async () => {
      const t = await store();
      const seller = await signUp(t, "seller", "10.20.0.1");
      const found = await t.users.findById(seller.userId);
      expect(found).toMatchObject({ id: seller.userId, name: "Test User", role: "seller" });
      expect(found?.createdAt).toBeInstanceOf(Date);
      expect((await t.users.findByEmail(seller.email.toUpperCase()))?.id).toBe(seller.userId);
      expect(await t.users.findById("missing-id")).toBeNull();
      expect(await t.users.findByEmail("missing@example.test")).toBeNull();
      await t.users.setRole(seller.userId, "buyer");
      expect((await t.users.findById(seller.userId))?.role).toBe("buyer");
      const counts = await t.users.countByRole();
      expect(counts.buyer + counts.seller + counts.moderator).toBeGreaterThanOrEqual(1);
      await expect(t.users.ping()).resolves.toBeUndefined();
    });

    it(`T-SEC-003: [identity] ${name} treats injection strings as data`, async () => {
      const t = await store();
      const before = await t.users.countByRole();
      const name = `Robert'); DROP TABLE "user";--`;
      const email = "o'brien+x@example.test";
      const res = await call(t, "post", "/v1/sign-up", { body: { name, email, password: goodPassword }, ip: "10.20.0.2" });
      expect(res.status).toBe(201);
      const stored = await t.users.findByEmail(email);
      expect(stored?.name).toBe(name);
      const lookup = await call(t, "get", `/internal/v1/users/${stored?.id ?? "none"}`, { caller: "catalog" });
      expect(lookup.body.displayName).toBe(name);
      const injectedId = await call(t, "get", `/internal/v1/users/${encodeURIComponent("x' OR '1'='1")}`, { caller: "catalog" });
      expect([400, 404]).toContain(injectedId.status);
      const after = await t.users.countByRole();
      expect(after.buyer).toBe(before.buyer + 1);
    });

    it(`T-COD-004: [identity] ${name} writes nothing on invalid input`, async () => {
      const t = await store();
      const before = await t.users.countByRole();
      for (const body of [
        { name: "A", email: "bad", password: goodPassword },
        { name: "A", email: "a@example.test", password: "short" },
        { name: "A", email: "a@example.test", password: goodPassword, role: "moderator" },
        {},
      ]) {
        const res = await call(t, "post", "/v1/sign-up", { body, ip: "10.20.0.3" });
        expect(res.status).toBe(400);
      }
      expect(await t.users.countByRole()).toEqual(before);
    });
  });
}
