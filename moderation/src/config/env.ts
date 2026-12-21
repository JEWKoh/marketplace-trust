export type Env = Record<string, string | undefined>;

/** The services that may call moderation, one token each (SPEC.md sections 6.3 and 15). */
export const callers = ["web", "catalog", "community", "orders"] as const;
export type Caller = (typeof callers)[number];

/** The four tokens moderation receives. */
export const moderationTokenVariables = ["TOKEN_WEB_TO_MODERATION", "TOKEN_CATALOG_TO_MODERATION", "TOKEN_COMMUNITY_TO_MODERATION", "TOKEN_ORDERS_TO_MODERATION"] as const;

/** The four tokens moderation sends. */
export const identityTokenVariable = "TOKEN_MODERATION_TO_IDENTITY";
export const catalogTokenVariable = "TOKEN_MODERATION_TO_CATALOG";
export const communityTokenVariable = "TOKEN_MODERATION_TO_COMMUNITY";
export const ordersTokenVariable = "TOKEN_MODERATION_TO_ORDERS";

const variableOf: Record<Caller, (typeof moderationTokenVariables)[number]> = {
  web: "TOKEN_WEB_TO_MODERATION",
  catalog: "TOKEN_CATALOG_TO_MODERATION",
  community: "TOKEN_COMMUNITY_TO_MODERATION",
  orders: "TOKEN_ORDERS_TO_MODERATION",
};

export const minTokenLength = 32;
export const listenHost = "127.0.0.1";
export const listenPort = 4005;

/** A configuration problem. The message names the variable and never holds a value. */
export class ConfigError extends Error {
  constructor(
    readonly variable: string,
    reason: string,
  ) {
    super(`${variable}: ${reason}`);
    this.name = "ConfigError";
  }
}

export interface Config {
  host: string;
  port: number;
  databaseUrl: string;
  identityUrl: string;
  identityToken: string;
  catalogUrl: string;
  catalogToken: string;
  communityUrl: string;
  communityToken: string;
  ordersUrl: string;
  ordersToken: string;
  tokens: Record<Caller, string>;
}

function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value === "") throw new ConfigError(name, "is not set");
  return value;
}

function requiredToken(env: Env, name: string): string {
  const value = required(env, name);
  if (value.length < minTokenLength) throw new ConfigError(name, `must have at least ${minTokenLength} characters`);
  return value;
}

function requiredUrl(env: Env, name: string): string {
  const value = required(env, name);
  try {
    new URL(value);
  } catch {
    throw new ConfigError(name, "is not a valid URL");
  }
  return value;
}

/** Reads and checks everything. A missing or short token refuses the start. Nothing can turn this check off (NF-ZT-06). */
export function loadConfig(env: Env): Config {
  const host = env["HOST"] ?? listenHost;
  if (host !== listenHost) throw new ConfigError("HOST", `must be ${listenHost}`);
  const databaseUrl = required(env, "DATABASE_URL");
  const urls = {
    identityUrl: requiredUrl(env, "IDENTITY_URL"),
    catalogUrl: requiredUrl(env, "CATALOG_URL"),
    communityUrl: requiredUrl(env, "COMMUNITY_URL"),
    ordersUrl: requiredUrl(env, "ORDERS_URL"),
  };
  const seen = new Set<string>();
  const unique = (name: string): string => {
    const value = requiredToken(env, name);
    if (seen.has(value)) throw new ConfigError(name, "must differ from the other tokens");
    seen.add(value);
    return value;
  };
  const sent = {
    identityToken: unique(identityTokenVariable),
    catalogToken: unique(catalogTokenVariable),
    communityToken: unique(communityTokenVariable),
    ordersToken: unique(ordersTokenVariable),
  };
  const tokens = {} as Record<Caller, string>;
  for (const caller of callers) tokens[caller] = unique(variableOf[caller]);
  return { host, port: listenPort, databaseUrl, ...urls, ...sent, tokens };
}
