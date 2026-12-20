import { randomBytes } from "node:crypto";
import { catalogTokenVariables, identityTokenVariable } from "../../src/config/env.js";

/** A complete environment for the catalog service with fresh random tokens (NF-ZT-07). */
export function validEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {
    HOST: "127.0.0.1",
    DATABASE_URL: "postgresql://catalog_svc:placeholder@127.0.0.1:5432/marketplace",
    IDENTITY_URL: "http://127.0.0.1:4001",
  };
  for (const name of [...catalogTokenVariables, identityTokenVariable]) env[name] = randomBytes(24).toString("hex");
  return env;
}
