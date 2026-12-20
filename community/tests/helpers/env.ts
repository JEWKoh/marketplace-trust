import { randomBytes } from "node:crypto";
import {
  catalogTokenVariable,
  communityTokenVariables,
  identityTokenVariable,
  moderationTokenVariable,
  ordersTokenVariable,
  trustTokenVariable,
} from "../../src/config/env.js";

/** A complete environment for the community service with fresh random tokens (NF-ZT-07). */
export function validEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {
    HOST: "127.0.0.1",
    DATABASE_URL: "postgresql://community_svc:placeholder@127.0.0.1:5432/marketplace",
    IDENTITY_URL: "http://127.0.0.1:4001",
    CATALOG_URL: "http://127.0.0.1:4002",
    ORDERS_URL: "http://127.0.0.1:4004",
    TRUST_URL: "http://127.0.0.1:4006",
    MODERATION_URL: "http://127.0.0.1:4005",
  };
  const names = [...communityTokenVariables, identityTokenVariable, catalogTokenVariable, ordersTokenVariable, trustTokenVariable, moderationTokenVariable];
  for (const name of names) env[name] = randomBytes(24).toString("hex");
  return env;
}
