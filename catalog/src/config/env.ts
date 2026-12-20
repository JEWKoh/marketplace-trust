export type Env = Record<string, string | undefined>;

export const callers = ["web", "community", "orders", "moderation"] as const;
export type Caller = (typeof callers)[number];

/** The four tokens catalog receives (SPEC.md sections 6.3 and 15). */
export const catalogTokenVariables = [
  "TOKEN_WEB_TO_CATALOG",
  "TOKEN_COMMUNITY_TO_CATALOG",
  "TOKEN_ORDERS_TO_CATALOG",
  "TOKEN_MODERATION_TO_CATALOG",
] as const;

/** The three tokens catalog sends (SPEC.md sections 6.3 and 15). The seed script needs the identity token only. */
export const identityTokenVariable = "TOKEN_CATALOG_TO_IDENTITY";
export const trustTokenVariable = "TOKEN_CATALOG_TO_TRUST";
export const moderationTokenVariable = "TOKEN_CATALOG_TO_MODERATION";

const variableOf: Record<Caller, (typeof catalogTokenVariables)[number]> = {
  web: "TOKEN_WEB_TO_CATALOG",
  community: "TOKEN_COMMUNITY_TO_CATALOG",
  orders: "TOKEN_ORDERS_TO_CATALOG",
  moderation: "TOKEN_MODERATION_TO_CATALOG",
};

export const minTokenLength = 32;
export const listenHost = "127.0.0.1";
export const listenPort = 4002;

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

/** What the service and the seed script both need: the database and the way to reach identity. */
export interface SeedSettings {
  databaseUrl: string;
  identityUrl: string;
  identityToken: string;
}

export interface Config extends SeedSettings {
  host: string;
  port: number;
  tokens: Record<Caller, string>;
  trustUrl: string;
  trustToken: string;
  moderationUrl: string;
  moderationToken: string;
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

/** Settings that the seed script uses. It needs no incoming token. */
export function loadSeedSettings(env: Env): SeedSettings {
  return {
    databaseUrl: required(env, "DATABASE_URL"),
    identityUrl: requiredUrl(env, "IDENTITY_URL"),
    identityToken: requiredToken(env, identityTokenVariable),
  };
}

/** Reads and checks everything. A missing or short token refuses the start. Nothing can turn this check off (NF-ZT-06). */
export function loadConfig(env: Env): Config {
  const host = env["HOST"] ?? listenHost;
  if (host !== listenHost) throw new ConfigError("HOST", `must be ${listenHost}`);
  const settings = loadSeedSettings(env);
  const tokens = {} as Record<Caller, string>;
  const trustUrl = requiredUrl(env, "TRUST_URL");
  const moderationUrl = requiredUrl(env, "MODERATION_URL");
  const trustToken = requiredToken(env, trustTokenVariable);
  const moderationToken = requiredToken(env, moderationTokenVariable);
  const seen = new Set<string>([settings.identityToken]);
  for (const [name, value] of [[trustTokenVariable, trustToken], [moderationTokenVariable, moderationToken]] as const) {
    if (seen.has(value)) throw new ConfigError(name, "must differ from the other tokens");
    seen.add(value);
  }
  for (const caller of callers) {
    const name = variableOf[caller];
    const value = requiredToken(env, name);
    if (seen.has(value)) throw new ConfigError(name, "must differ from the other tokens");
    seen.add(value);
    tokens[caller] = value;
  }
  return { ...settings, host, port: listenPort, tokens, trustUrl, trustToken, moderationUrl, moderationToken };
}
