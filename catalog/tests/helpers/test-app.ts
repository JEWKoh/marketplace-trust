import { randomBytes } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import type { Test } from "supertest";
import { callers, type Caller } from "../../src/config/env.js";
import type { ListingRepository, ModerationClient, Role, Scorer } from "../../src/domain/ports.js";
import { createApp } from "../../src/routes/app.js";
import { CatalogService } from "../../src/services/catalog-service.js";
import { seedCategories } from "../../src/domain/seed-data.js";
import { FakeIdentity } from "./fake-identity.js";
import { FakeModeration } from "./fake-moderation.js";
import { MemoryListingRepository } from "./memory-listings.js";

export interface Harness {
  app: Express;
  tokens: Record<Caller, string>;
  logs: string[];
  listings: ListingRepository;
  identity: FakeIdentity;
  moderation: FakeModeration;
  service: CatalogService;
  clock: { now: number };
}

export interface TestApp extends Harness {
  store: MemoryListingRepository;
  scorerCalls: { title: string; description: string }[];
}

export interface BuildOptions {
  limits?: { addressMax?: number; clientIpMax?: number };
  checkDatabase?: () => Promise<void>;
  scorer?: Scorer;
  moderation?: ModerationClient;
  listings?: (store: MemoryListingRepository) => ListingRepository;
}

/** Tokens are made fresh for every app (NF-ZT-07). */
export function makeTokens(): Record<Caller, string> {
  return Object.fromEntries(callers.map((c) => [c, randomBytes(24).toString("hex")])) as Record<Caller, string>;
}

/** The app on top of any listing store: the memory fake or PostgreSQL. Identity is always the fake. */
export function assembleApp(listings: ListingRepository, options: BuildOptions = {}): Harness & { scorerCalls: { title: string; description: string }[] } {
  const tokens = makeTokens();
  const logs: string[] = [];
  const clock = { now: 1_800_000_000_000 };
  const identity = new FakeIdentity();
  const scorerCalls: { title: string; description: string }[] = [];
  const moderation = new FakeModeration();
  const inner: Scorer = options.scorer ?? { score: async () => ({ status: "published", holdReason: null }) };
  const scorer: Scorer = {
    score: async (input) => {
      scorerCalls.push(input);
      return inner.score(input);
    },
  };
  const service = new CatalogService({ listings, identity, scorer, moderation: options.moderation ?? moderation, now: () => new Date(clock.now) });
  const app = createApp({
    config: { tokens },
    service,
    checkDatabase: options.checkDatabase ?? (() => listings.ping()),
    log: (line) => logs.push(line),
    now: () => clock.now,
    ...(options.limits ? { limits: options.limits } : {}),
  });
  return { app, tokens, logs, listings, identity, moderation, service, clock, scorerCalls };
}

/** The app on top of the memory fakes. The 4 categories are present, as after the seed script. */
export function buildTestApp(options: BuildOptions = {}): TestApp {
  const store = new MemoryListingRepository();
  store.categories.push(...seedCategories);
  const listings = options.listings ? options.listings(store) : store;
  return { ...assembleApp(listings, options), store };
}

export interface CallOptions {
  /** Which service token to send. Null sends none. Default web. */
  caller?: Caller | null;
  /** A literal token, used instead of the caller token. */
  token?: string;
  cookie?: string;
  ip?: string;
  body?: unknown;
  rawBody?: string;
  requestId?: string;
}

type Method = "get" | "post" | "patch";

/** Sends one request the way web would. */
export function call(t: Harness, method: Method, path: string, options: CallOptions = {}): Test {
  const req = request(t.app)[method](path);
  const caller = options.caller === undefined ? "web" : options.caller;
  const token = options.token ?? (caller ? t.tokens[caller] : undefined);
  if (token) req.set("Authorization", `Bearer ${token}`);
  if (options.cookie !== undefined) req.set("X-User-Cookie", options.cookie);
  if (options.ip) req.set("X-Client-Ip", options.ip);
  if (options.requestId) req.set("X-Request-Id", options.requestId);
  if (options.rawBody !== undefined) req.set("Content-Type", "application/json").send(options.rawBody);
  else if (options.body !== undefined) req.send(options.body as object);
  return req;
}

export const validListing = {
  title: "Stoneware Mug",
  description: "Hand glazed, holds 300 ml.",
  priceCents: 1800,
  categorySlug: "home",
  pictureKey: "mug",
} as const;

export interface Signed {
  userId: string;
  cookie: string;
}

export function signedIn(t: Harness, role: Role = "buyer", name = "Test User"): Signed {
  const account = t.identity.addUser(role, name);
  return { userId: account.userId, cookie: account.cookie };
}

/** Creates a listing through the API as the given seller and returns the body. Time moves on by one minute. */
export async function createListing(t: Harness, seller: Signed, overrides: Record<string, unknown> = {}): Promise<{ id: string; status: string; [key: string]: unknown }> {
  t.clock.now += 60_000;
  const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, ...overrides }, ip: "10.1.0.1" });
  if (res.status !== 201) throw new Error(`create failed with ${res.status}`);
  return res.body as { id: string; status: string };
}
