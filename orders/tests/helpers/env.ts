import { randomBytes } from "node:crypto";
import { catalogTokenVariable, identityTokenVariable, moderationTokenVariable, ordersTokenVariables, trustTokenVariable } from "../../src/config/env.js";

/** A complete environment for the orders service with fresh random tokens (NF-ZT-07). */
export function validEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {
    HOST: "127.0.0.1",
    DATABASE_URL: "postgresql://orders_svc:placeholder@127.0.0.1:5432/marketplace",
    IDENTITY_URL: "http://127.0.0.1:4001",
    CATALOG_URL: "http://127.0.0.1:4002",
    TRUST_URL: "http://127.0.0.1:4006",
    MODERATION_URL: "http://127.0.0.1:4005",
  };
  for (const name of [...ordersTokenVariables, identityTokenVariable, catalogTokenVariable, trustTokenVariable, moderationTokenVariable]) env[name] = randomBytes(24).toString("hex");
  return env;
}
