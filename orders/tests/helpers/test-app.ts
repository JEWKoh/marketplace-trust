import { randomBytes } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import type { Test } from "supertest";
import { callers, type Caller } from "../../src/config/env.js";
import type { CatalogListing, ModerationClient, OrderRepository, Role, ScoreInput, Scorer } from "../../src/domain/ports.js";
import { createApp } from "../../src/routes/app.js";
import { OrderService } from "../../src/services/order-service.js";
import { FakeCatalog } from "./fake-catalog.js";
import { FakeIdentity } from "./fake-identity.js";
import { FakeModeration } from "./fake-moderation.js";
import { MemoryOrderRepository } from "./memory-orders.js";

export interface Harness {
  app: Express;
  tokens: Record<Caller, string>;
  logs: string[];
  orders: OrderRepository;
  identity: FakeIdentity;
  catalog: FakeCatalog;
  moderation: FakeModeration;
  service: OrderService;
  clock: { now: number };
}

export interface TestApp extends Harness {
  store: MemoryOrderRepository;
  scorerCalls: ScoreInput[];
}

export interface BuildOptions {
  limits?: { addressMax?: number; clientIpMax?: number };
  checkDatabase?: () => Promise<void>;
  scorer?: Scorer;
  moderation?: ModerationClient;
  warn?: (code: string) => void;
  orders?: (store: MemoryOrderRepository) => OrderRepository;
}

/** Tokens are made fresh for every app (NF-ZT-07). */
export function makeTokens(): Record<Caller, string> {
  return Object.fromEntries(callers.map((c) => [c, randomBytes(24).toString("hex")])) as Record<Caller, string>;
}

/** The app on top of any order store: the memory fake or PostgreSQL. Identity and catalog are always fakes. */
export function assembleApp(orders: OrderRepository, options: BuildOptions = {}): Harness & { scorerCalls: ScoreInput[] } {
  const tokens = makeTokens();
  const logs: string[] = [];
  const clock = { now: 1_800_000_000_000 };
  const identity = new FakeIdentity();
  const catalog = new FakeCatalog();
  const scorerCalls: ScoreInput[] = [];
  const moderation = new FakeModeration();
  const inner = options.scorer ?? { score: async () => ({ status: "published", holdReason: null }) };
  const scorer: Scorer = {
    score: async (input) => {
      scorerCalls.push(input);
      return inner.score(input);
    },
  };
  const service = new OrderService({ orders, identity, catalog, scorer, moderation: options.moderation ?? moderation, now: () => new Date(clock.now), ...(options.warn ? { warn: options.warn } : {}) });
  const app = createApp({
    config: { tokens },
    service,
    checkDatabase: options.checkDatabase ?? (() => orders.ping()),
    log: (line) => logs.push(line),
    now: () => clock.now,
    ...(options.limits ? { limits: options.limits } : {}),
  });
  return { app, tokens, logs, orders, identity, catalog, moderation, service, clock, scorerCalls };
}

/** The app on top of the memory fakes. */
export function buildTestApp(options: BuildOptions = {}): TestApp {
  const store = new MemoryOrderRepository();
  const orders = options.orders ? options.orders(store) : store;
  return { ...assembleApp(orders, options), store };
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

export const validAddress = {
  name: "Bea Buyer",
  line1: "12 Demo Street",
  city: "Sampletown",
  postcode: "10115",
  country: "Demo Land",
} as const;

export interface Signed {
  userId: string;
  cookie: string;
}

export function signedIn(t: Harness, role: Role = "buyer", name = "Test User"): Signed {
  const account = t.identity.addUser(role, name);
  return { userId: account.userId, cookie: account.cookie };
}

/** A published listing of the given seller in the fake catalog. */
export function listingOf(t: Harness, seller: Signed, overrides: Partial<CatalogListing> = {}): CatalogListing {
  return t.catalog.add({ sellerId: seller.userId, ...overrides });
}

/** A line of an order: a listing from the fake catalog (its id) or a bare listing id. */
export type LineInput = { listingId: string; quantity?: number } | { id: string; quantity?: number };

const lineId = (line: LineInput): string => ("listingId" in line ? line.listingId : line.id);

export function orderBody(lines: LineInput[], extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    lines: lines.map((line) => ({ listingId: lineId(line), quantity: line.quantity ?? 1 })),
    address: { ...validAddress },
    payment: { method: "demo" },
    ...extra,
  };
}

/** Places an order through the API as the given buyer and returns the body. Time moves on by one minute. */
export async function placeOrder(
  t: Harness,
  buyer: Signed,
  lines: LineInput[],
  extra: Record<string, unknown> = {},
): Promise<{ id: string; status: string; totalCents: number; [key: string]: unknown }> {
  t.clock.now += 60_000;
  const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody(lines, extra), ip: "10.1.0.1" });
  if (res.status !== 201) throw new Error(`order failed with ${res.status}`);
  return res.body as { id: string; status: string; totalCents: number };
}
