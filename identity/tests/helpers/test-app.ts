import { randomBytes } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import type { Test } from "supertest";
import { callers, type Caller } from "../../src/config/env.js";
import type { UserRepository } from "../../src/domain/ports.js";
import { createApp } from "../../src/routes/app.js";
import { memoryAdapter } from "better-auth/adapters/memory";
import type { BetterAuthOptions } from "better-auth";
import { BetterAuthGateway, createAuth } from "../../src/repositories/better-auth.js";
import { IdentityService } from "../../src/services/identity-service.js";
import { createMemoryDb, MemoryUserRepository, type MemoryDb } from "./memory-db.js";

export const webOrigin = "http://web.test";
export const goodPassword = "correct horse battery";

export interface Harness {
  app: Express;
  tokens: Record<Caller, string>;
  logs: string[];
  users: UserRepository;
  clock: { now: number };
  webOrigin: string;
}

export interface TestApp extends Harness {
  db: MemoryDb;
  gateway: BetterAuthGateway;
  authSecret: string;
}

export interface BuildOptions {
  limits?: { addressMax?: number; clientIpMax?: number };
  checkDatabase?: () => Promise<void>;
  users?: (db: MemoryDb) => UserRepository;
}

/** Tokens are made fresh for every app (NF-ZT-07). */
export function makeTokens(): Record<Caller, string> {
  return Object.fromEntries(callers.map((c) => [c, randomBytes(24).toString("hex")])) as Record<Caller, string>;
}

/** The app on top of any store: the memory fake or PostgreSQL. */
export function assembleApp(store: { database: BetterAuthOptions["database"]; users: UserRepository }, options: BuildOptions = {}): Harness & { gateway: BetterAuthGateway; authSecret: string } {
  const tokens = makeTokens();
  const logs: string[] = [];
  const clock = { now: 1_800_000_000_000 };
  const authSecret = randomBytes(32).toString("hex");
  const auth = createAuth({ secret: authSecret, baseUrl: "http://identity.test", webOrigin, database: store.database });
  const gateway = new BetterAuthGateway(auth);
  const service = new IdentityService({ auth: gateway, users: store.users });
  const app = createApp({
    config: { webOrigin, tokens },
    service,
    checkDatabase: options.checkDatabase ?? (() => store.users.ping()),
    log: (line) => logs.push(line),
    now: () => clock.now,
    ...(options.limits ? { limits: options.limits } : {}),
  });
  return { app, tokens, logs, users: store.users, gateway, clock, webOrigin, authSecret };
}

export function buildTestApp(options: BuildOptions = {}): TestApp {
  const db = createMemoryDb();
  const users = options.users ? options.users(db) : new MemoryUserRepository(db);
  return { ...assembleApp({ database: memoryAdapter(db), users }, options), db };
}

export interface CallOptions {
  /** Which service token to send. Null sends none. Default web. */
  caller?: Caller | null;
  /** A literal token, used instead of the caller token. */
  token?: string;
  /** Origin header. Default is the web origin. Null sends none. */
  origin?: string | null;
  cookie?: string;
  ip?: string;
  body?: unknown;
  rawBody?: string;
  requestId?: string;
}

/** Sends one request the way web would. */
export function call(t: Harness, method: "get" | "post", path: string, options: CallOptions = {}): Test {
  const req = request(t.app)[method](path);
  const caller = options.caller === undefined ? "web" : options.caller;
  const token = options.token ?? (caller ? t.tokens[caller] : undefined);
  if (token) req.set("Authorization", `Bearer ${token}`);
  const origin = options.origin === undefined ? t.webOrigin : options.origin;
  if (origin !== null && method === "post") req.set("Origin", origin);
  if (options.cookie !== undefined) req.set("X-User-Cookie", options.cookie);
  if (options.ip) req.set("X-Client-Ip", options.ip);
  if (options.requestId) req.set("X-Request-Id", options.requestId);
  if (options.rawBody !== undefined) req.set("Content-Type", "application/json").send(options.rawBody);
  else if (options.body !== undefined) req.send(options.body as object);
  return req;
}

let counter = 0;
export function uniqueEmail(prefix = "user"): string {
  counter += 1;
  return `${prefix}${counter}@example.test`;
}

export interface SignedUp {
  userId: string;
  email: string;
  cookie: string;
  setCookies: string[];
}

/** The cookie pair to send back, built from Set-Cookie headers. */
export function cookieFrom(setCookies: string[]): string {
  return setCookies
    .map((c) => c.split(";")[0] ?? "")
    .filter((pair) => !pair.endsWith("="))
    .join("; ");
}

export async function signUp(t: Harness, role: "buyer" | "seller" | "moderator" = "buyer", ip = "10.0.0.1"): Promise<SignedUp> {
  const email = uniqueEmail();
  const res = await call(t, "post", "/v1/sign-up", { body: { name: "Test User", email, password: goodPassword }, ip });
  if (res.status !== 201) throw new Error(`sign-up failed with ${res.status}`);
  const userId = (res.body as { user: { id: string } }).user.id;
  if (role !== "buyer") await t.users.setRole(userId, role);
  const setCookies = res.headers["set-cookie"] as unknown as string[];
  return { userId, email, cookie: cookieFrom(setCookies), setCookies };
}
