import { readFileSync } from "node:fs";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

const examples = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/order-score.valid.json`, "utf8")) as { response: Record<string, unknown>[] }).response;

/** An allow answer and a block answer taken from the shared contract examples. */
export const allowAnswer = examples[0] as Record<string, unknown>;
export const blockAnswer = examples[1] as Record<string, unknown>;
/** A flag answer between the two thresholds. */
export const flagAnswer = { score: 0.5, decision: "flag", reason: "fraud_cost_threshold", thresholds: { flag: 0.35, block: 0.9 } };

export interface SeenCall {
  url: string;
  method: string | undefined;
  authorization: string | null;
  body: Record<string, unknown>;
}

/** A fake trust over fetch. It records every call and answers with the same body. */
export function fakeTrust(body: unknown, status = 200): { fetchImpl: typeof fetch; seen: SeenCall[] } {
  const seen: SeenCall[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    seen.push({
      url: String(input),
      method: init?.method,
      authorization: new Headers(init?.headers).get("Authorization"),
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
  return { fetchImpl, seen };
}

/** Trust that refuses connections. */
export const refused: typeof fetch = async () => {
  throw new TypeError("fetch failed: connect ECONNREFUSED 127.0.0.1:4006");
};

/** A call that only ends when it is aborted, which is what a trust slower than the limit looks like. */
export const hanging: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });
