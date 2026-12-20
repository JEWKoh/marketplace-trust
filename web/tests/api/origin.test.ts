import { describe, expect, it, vi } from "vitest";
import { errorBodySchema } from "../../../contracts/errors";
import { createStateChangingHandler } from "../../src/server/http";

const webOrigin = "http://web.invalid:3000";

function post(origin: string | null, method = "POST"): Request {
  const headers = new Headers({ cookie: "session=abc", "content-type": "application/json" });
  if (origin !== null) headers.set("origin", origin);
  return new Request("http://web.invalid:3000/api/anything", { method, headers, body: "{}" });
}

describe("origin check (NF-SEC-06)", () => {
  it("T-SEC-011 a POST with a foreign Origin is refused with 403 E_ORIGIN and the handler is not called", async () => {
    const inner = vi.fn(async () => new Response("done"));
    const handler = createStateChangingHandler(inner, { webOrigin });
    const response = await handler(post("https://evil.example"));
    expect(response.status).toBe(403);
    const body = errorBodySchema.parse(await response.json());
    expect(body.error.code).toBe("E_ORIGIN");
    expect(inner).not.toHaveBeenCalled();
  });

  it("T-SEC-011 an Origin that only starts like the web origin is refused", async () => {
    const handler = createStateChangingHandler(async () => new Response("done"), { webOrigin });
    for (const origin of [`${webOrigin}.evil.example`, "http://web.invalid:3001", "https://web.invalid:3000", "null"]) {
      expect((await handler(post(origin))).status, origin).toBe(403);
    }
  });

  it("T-SEC-012 a POST without an Origin header is refused with 403 E_ORIGIN", async () => {
    const inner = vi.fn(async () => new Response("done"));
    const response = await createStateChangingHandler(inner, { webOrigin })(post(null));
    expect(response.status).toBe(403);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_ORIGIN");
    expect(inner).not.toHaveBeenCalled();
  });

  it("T-SEC-012 PUT, PATCH and DELETE are checked in the same way", async () => {
    const handler = createStateChangingHandler(async () => new Response("done"), { webOrigin });
    for (const method of ["PUT", "PATCH", "DELETE"]) {
      expect((await handler(post(null, method))).status, method).toBe(403);
      expect((await handler(post("https://evil.example", method))).status, method).toBe(403);
    }
  });

  it("T-SEC-011 the configured web origin is accepted", async () => {
    const inner = vi.fn(async () => new Response("done"));
    const response = await createStateChangingHandler(inner, { webOrigin })(post(webOrigin));
    expect(response.status).toBe(200);
    expect(inner).toHaveBeenCalledTimes(1);
  });

  it("T-SEC-011 the error body carries a fresh request id and nothing from the request", async () => {
    const handler = createStateChangingHandler(async () => new Response("done"), { webOrigin });
    const first = errorBodySchema.parse(await (await handler(post("https://evil.example"))).json());
    const second = errorBodySchema.parse(await (await handler(post("https://evil.example"))).json());
    expect(first.error.requestId).not.toBe(second.error.requestId);
    expect(JSON.stringify(first)).not.toMatch(/evil|session=abc/);
  });
});
