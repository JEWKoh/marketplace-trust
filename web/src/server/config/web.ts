export type Env = Record<string, string | undefined>;

/** The only origin a browser may use for a state-changing request (NF-SEC-06). */
export function getWebOrigin(env: Env = process.env): string {
  const configured = env.WEB_ORIGIN ?? "http://127.0.0.1:3000";
  return new URL(configured).origin;
}
