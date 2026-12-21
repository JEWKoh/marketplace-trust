import { randomBytes } from "node:crypto";
import { catalogTokenVariable, communityTokenVariable, identityTokenVariable, moderationTokenVariables, ordersTokenVariable } from "../../src/config/env.js";

/** A complete environment for the moderation service with fresh random tokens (NF-ZT-07). */
export function validEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {
    HOST: "127.0.0.1",
    DATABASE_URL: "postgresql://moderation_svc:placeholder@127.0.0.1:5432/marketplace",
    IDENTITY_URL: "http://127.0.0.1:4001",
    CATALOG_URL: "http://127.0.0.1:4002",
    COMMUNITY_URL: "http://127.0.0.1:4003",
    ORDERS_URL: "http://127.0.0.1:4004",
  };
  const names = [...moderationTokenVariables, identityTokenVariable, catalogTokenVariable, communityTokenVariable, ordersTokenVariable];
  for (const name of names) env[name] = randomBytes(24).toString("hex");
  return env;
}
