import { randomBytes } from "node:crypto";
import { identityTokenVariables } from "../../src/config/env.js";

/** A complete environment for the identity service with fresh random tokens (NF-ZT-07). */
export function validEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {
    HOST: "127.0.0.1",
    WEB_ORIGIN: "http://127.0.0.1:3000",
    DATABASE_URL: "postgresql://identity_svc:placeholder@127.0.0.1:5432/marketplace",
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    BETTER_AUTH_URL: "http://127.0.0.1:4001",
  };
  for (const name of identityTokenVariables) env[name] = randomBytes(24).toString("hex");
  return env;
}
