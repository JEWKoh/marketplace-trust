export type Env = Record<string, string | undefined>;

export const callers = ["web", "catalog", "community", "orders", "moderation"] as const;
export type Caller = (typeof callers)[number];

/** The five tokens identity receives and no other (SPEC.md section 6.3 and 15). Identity sends none. */
export const identityTokenVariables = [
  "TOKEN_WEB_TO_IDENTITY",
  "TOKEN_CATALOG_TO_IDENTITY",
  "TOKEN_COMMUNITY_TO_IDENTITY",
  "TOKEN_ORDERS_TO_IDENTITY",
  "TOKEN_MODERATION_TO_IDENTITY",
] as const;

const variableOf: Record<Caller, (typeof identityTokenVariables)[number]> = {
  web: "TOKEN_WEB_TO_IDENTITY",
  catalog: "TOKEN_CATALOG_TO_IDENTITY",
  community: "TOKEN_COMMUNITY_TO_IDENTITY",
  orders: "TOKEN_ORDERS_TO_IDENTITY",
  moderation: "TOKEN_MODERATION_TO_IDENTITY",
};

export const minTokenLength = 32;
export const minPasswordLength = 12;
export const listenHost = "127.0.0.1";
export const listenPort = 4001;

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

export interface AuthSettings {
  databaseUrl: string;
  authSecret: string;
  authUrl: string;
  webOrigin: string;
}

export interface Config extends AuthSettings {
  host: string;
  port: number;
  tokens: Record<Caller, string>;
}

function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value === "") throw new ConfigError(name, "is not set");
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

/** Settings that Better Auth and the database need. The seed script uses these without the tokens. */
export function loadAuthSettings(env: Env): AuthSettings {
  const webOrigin = requiredUrl(env, "WEB_ORIGIN");
  if (new URL(webOrigin).origin !== webOrigin) throw new ConfigError("WEB_ORIGIN", "must be an origin without a path");
  const authSecret = required(env, "BETTER_AUTH_SECRET");
  if (authSecret.length < minTokenLength) throw new ConfigError("BETTER_AUTH_SECRET", `must have at least ${minTokenLength} characters`);
  return {
    databaseUrl: required(env, "DATABASE_URL"),
    authSecret,
    authUrl: requiredUrl(env, "BETTER_AUTH_URL"),
    webOrigin,
  };
}

/** Reads and checks everything. A missing or short token refuses the start. Nothing can turn this check off (NF-ZT-06). */
export function loadConfig(env: Env): Config {
  const host = env["HOST"] ?? listenHost;
  if (host !== listenHost) throw new ConfigError("HOST", `must be ${listenHost}`);
  const settings = loadAuthSettings(env);
  const tokens = {} as Record<Caller, string>;
  const seen = new Set<string>();
  for (const caller of callers) {
    const name = variableOf[caller];
    const value = required(env, name);
    if (value.length < minTokenLength) throw new ConfigError(name, `must have at least ${minTokenLength} characters`);
    if (seen.has(value)) throw new ConfigError(name, "must differ from the other tokens");
    seen.add(value);
    tokens[caller] = value;
  }
  return { ...settings, host, port: listenPort, tokens };
}

/** The seed password comes from the environment only (NF-SEC-12). */
export function loadSeedPassword(env: Env): string {
  const value = required(env, "SEED_PASSWORD");
  if (value.length < minPasswordLength) throw new ConfigError("SEED_PASSWORD", `must have at least ${minPasswordLength} characters`);
  return value;
}
