import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { jsonResponse } from "../../src/server/http";
import { proxy } from "../../src/proxy";

describe("web headers (NF-SEC-08)", () => {
  it("T-SEC-014 the proxy sets the Content-Security-Policy with default-src self and frame-ancestors none", () => {
    const response = proxy(new NextRequest("http://web.invalid:3000/"));
    const csp = response.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp).toContain("object-src 'none'");
  });

  it("T-SEC-014 the proxy sets nosniff and a Referrer-Policy", () => {
    const response = proxy(new NextRequest("http://web.invalid:3000/"));
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("T-SEC-014 each request gets a new nonce and the proxy takes no authorisation decision", () => {
    const first = proxy(new NextRequest("http://web.invalid:3000/dashboard"));
    const second = proxy(new NextRequest("http://web.invalid:3000/dashboard"));
    const nonce = (value: string | null) => /'nonce-([^']+)'/.exec(value ?? "")?.[1];
    expect(nonce(first.headers.get("content-security-policy"))).toBeTruthy();
    expect(nonce(first.headers.get("content-security-policy"))).not.toBe(nonce(second.headers.get("content-security-policy")));
    expect(first.status).toBe(200);
    expect(first.headers.get("location")).toBeNull();
  });
});

describe("JSON answers (NF-SEC-08)", () => {
  it("T-SEC-015 a JSON response has nosniff and no-store and no X-Powered-By", async () => {
    const response = jsonResponse({ status: "ok" });
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-powered-by")).toBeNull();
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("T-SEC-015 the error answer of the origin check has the same headers", async () => {
    const { createStateChangingHandler } = await import("../../src/server/http");
    const handler = createStateChangingHandler(async () => jsonResponse({}), { webOrigin: "http://web.invalid:3000" });
    const response = await handler(new Request("http://web.invalid:3000/api/x", { method: "POST" }));
    expect(response.status).toBe(403);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
