import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ordersEligibilityResponse } from "../../src/domain/schemas.js";
import { HttpOrdersClient } from "../../src/repositories/http-orders-client.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

const token = "o".repeat(40);
const baseUrl = "http://orders.test";
const listingId = "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e";
const examples = JSON.parse(readFileSync(`${repoRoot}/contracts/orders/examples/eligibility.valid.json`, "utf8")) as { response: unknown[] };
const invalid = JSON.parse(readFileSync(`${repoRoot}/contracts/orders/examples/eligibility.invalid.json`, "utf8")) as { response: unknown[] };

function answer(status: number, body: unknown, seen: { url: string; authorization: string | null; method: string | undefined }[] = []): typeof fetch {
  return async (input, init) => {
    seen.push({ url: String(input), authorization: new Headers(init?.headers).get("Authorization"), method: init?.method });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
}

describe("the orders client (F-COM-04)", () => {
  it("T-COM-017: [community] the eligibility answers of the contract pass the schema and the invalid ones do not", () => {
    for (const example of examples.response) expect(ordersEligibilityResponse.safeParse(example).success).toBe(true);
    for (const example of invalid.response) expect(ordersEligibilityResponse.safeParse(example).success, JSON.stringify(example)).toBe(false);
  });

  it("T-COM-014: [community] it asks GET /internal/v1/eligibility with the community token and returns the boolean", async () => {
    const seen: { url: string; authorization: string | null; method: string | undefined }[] = [];
    const yes = new HttpOrdersClient({ baseUrl, token, fetchImpl: answer(200, { eligible: true }, seen) });
    expect(await yes.eligible("u2Rt9", listingId)).toBe(true);
    expect(seen).toEqual([{ url: `${baseUrl}/internal/v1/eligibility?buyerId=u2Rt9&listingId=${listingId}`, authorization: `Bearer ${token}`, method: "GET" }]);
    expect(await new HttpOrdersClient({ baseUrl, token, fetchImpl: answer(200, { eligible: false }) }).eligible("u2Rt9", listingId)).toBe(false);
  });

  it("T-COM-017: [community] a failure, a refusal, a bad body or an extra field is E_UPSTREAM and never eligible", async () => {
    const cases: [string, typeof fetch][] = [
      ["503", answer(503, { error: { code: "E_UPSTREAM", message: "x", requestId: listingId } })],
      ["401", answer(401, { error: { code: "E_SERVICE_AUTH", message: "x", requestId: listingId } })],
      ["html", answer(200, "<html>")],
      ["string", answer(200, { eligible: "yes" })],
      ["extra", answer(200, { eligible: true, orderId: listingId })],
      ["empty", answer(200, {})],
      [
        "refused",
        async () => {
          throw new TypeError("fetch failed: connect ECONNREFUSED 127.0.0.1:4004");
        },
      ],
    ];
    for (const [name, fetchImpl] of cases) {
      await expect(new HttpOrdersClient({ baseUrl, token, fetchImpl }).eligible("u2Rt9", listingId), name).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
  });

  it("T-COM-017: [community] the buyer id cannot change the path or add a query parameter", async () => {
    const seen: { url: string; authorization: string | null; method: string | undefined }[] = [];
    await new HttpOrdersClient({ baseUrl, token, fetchImpl: answer(200, { eligible: false }, seen) }).eligible("a&listingId=x/../../admin", listingId);
    const url = new URL(seen[0]?.url ?? "");
    expect(url.pathname).toBe("/internal/v1/eligibility");
    expect([...url.searchParams.keys()]).toEqual(["buyerId", "listingId"]);
    expect(url.searchParams.get("buyerId")).toBe("a&listingId=x/../../admin");
  });
});
