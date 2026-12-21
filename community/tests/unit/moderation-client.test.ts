import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HttpModerationClient } from "../../src/repositories/http-moderation-client.js";
import { queueItemResponse } from "../../src/domain/schemas.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

type Examples = { response: unknown[] };
const read = (kind: "valid" | "invalid"): Examples => JSON.parse(readFileSync(`${repoRoot}/contracts/moderation/examples/queue-submit.${kind}.json`, "utf8")) as Examples;
const item = {
  sourceType: "message" as const,
  sourceId: "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e",
  text: "Held text",
  status: "held" as const,
  reason: "spam_model",
  priority: "normal" as const,
};

function answer(status: number, body: unknown): typeof fetch {
  return async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("the moderation client (NF-ZT-05, NF-CON-01)", () => {
  it("T-ZT-009: [community] the queue item examples of the moderation contract are accepted and the invalid ones are not", () => {
    for (const example of read("valid").response) expect(queueItemResponse.safeParse(example).success, JSON.stringify(example)).toBe(true);
    for (const example of read("invalid").response) expect(queueItemResponse.safeParse(example).success, JSON.stringify(example)).toBe(false);
  });

  it("T-ZT-009: [community] an answer that is not a queue item means moderation did not take the item", async () => {
    const valid = read("valid").response[0];
    const client = (fetchImpl: typeof fetch): HttpModerationClient => new HttpModerationClient({ baseUrl: "http://peer.test", token: "t".repeat(40), fetchImpl });
    await expect(client(answer(201, valid)).submit(item)).resolves.toBeUndefined();
    for (const body of [{}, { ok: true }, "nope", [], { ...(valid as object), extra: 1 }]) {
      await expect(client(answer(200, body)).submit(item), JSON.stringify(body)).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
    await expect(client(answer(503, "<html>")).submit(item)).rejects.toMatchObject({ code: "E_UPSTREAM" });
  });
});
