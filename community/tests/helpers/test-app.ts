import { randomBytes } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import type { Test } from "supertest";
import { callers, type Caller } from "../../src/config/env.js";
import type { CatalogListing, MessageRepository, ModerationClient, Role, Scorer } from "../../src/domain/ports.js";
import { createApp } from "../../src/routes/app.js";
import { CommunityService } from "../../src/services/community-service.js";
import { FakeCatalog } from "./fake-catalog.js";
import { FakeIdentity } from "./fake-identity.js";
import { FakeModeration } from "./fake-moderation.js";
import { MemoryMessageRepository } from "./memory-messages.js";

export interface Harness {
  app: Express;
  tokens: Record<Caller, string>;
  logs: string[];
  messages: MessageRepository;
  identity: FakeIdentity;
  catalog: FakeCatalog;
  moderation: FakeModeration;
  service: CommunityService;
  clock: { now: number };
}

export interface ScorerInput {
  context: "message" | "review";
  text: string;
  stars?: number;
}

export interface TestApp extends Harness {
  store: MemoryMessageRepository;
  scorerCalls: ScorerInput[];
}

export interface BuildOptions {
  limits?: { addressMax?: number; clientIpMax?: number; messageMax?: number; messageIpMax?: number };
  checkDatabase?: () => Promise<void>;
  scorer?: Scorer;
  moderation?: ModerationClient;
  messages?: (store: MemoryMessageRepository) => MessageRepository;
}

/** Tokens are made fresh for every app (NF-ZT-07). */
export function makeTokens(): Record<Caller, string> {
  return Object.fromEntries(callers.map((c) => [c, randomBytes(24).toString("hex")])) as Record<Caller, string>;
}

/** The app on top of any message store: the memory fake or PostgreSQL. Identity, catalog and moderation are always fakes. */
export function assembleApp(messages: MessageRepository, options: BuildOptions = {}): Harness & { scorerCalls: ScorerInput[] } {
  const tokens = makeTokens();
  const logs: string[] = [];
  const clock = { now: 1_800_000_000_000 };
  const identity = new FakeIdentity();
  const catalog = new FakeCatalog();
  const moderation = new FakeModeration();
  const scorerCalls: ScorerInput[] = [];
  const inner: Scorer = options.scorer ?? { score: async () => ({ status: "published", holdReason: null }) };
  const scorer: Scorer = {
    score: async (input) => {
      scorerCalls.push(input);
      return inner.score(input);
    },
  };
  const service = new CommunityService({ messages, identity, catalog, scorer, moderation: options.moderation ?? moderation, now: () => new Date(clock.now) });
  const app = createApp({
    config: { tokens },
    service,
    checkDatabase: options.checkDatabase ?? (() => messages.ping()),
    log: (line) => logs.push(line),
    now: () => clock.now,
    ...(options.limits ? { limits: options.limits } : {}),
  });
  return { app, tokens, logs, messages, identity, catalog, moderation, service, clock, scorerCalls };
}

/** The app on top of the memory fakes. */
export function buildTestApp(options: BuildOptions = {}): TestApp {
  const store = new MemoryMessageRepository();
  const messages = options.messages ? options.messages(store) : store;
  return { ...assembleApp(messages, options), store };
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

export interface MessageView {
  id: string;
  listingId: string;
  buyerId: string;
  senderId: string;
  body: string;
  status: string;
  createdAt: string;
}

/** Sends a message through the API as the buyer. Time moves on by one minute so no rate limit is reached. */
export async function sendMessage(t: Harness, buyer: Signed, listing: { id: string }, body = "Is this still available?"): Promise<MessageView> {
  t.clock.now += 60_000;
  const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: listing.id, body }, ip: "10.1.0.1" });
  if (res.status !== 201) throw new Error(`message failed with ${res.status}`);
  return res.body as MessageView;
}

/** The seller answers in the thread of the buyer. */
export async function replyAs(t: Harness, seller: Signed, buyer: Signed, listing: { id: string }, body = "Yes, it is."): Promise<MessageView> {
  t.clock.now += 60_000;
  const res = await call(t, "post", "/v1/messages", { cookie: seller.cookie, body: { listingId: listing.id, buyerId: buyer.userId, body }, ip: "10.1.0.2" });
  if (res.status !== 201) throw new Error(`reply failed with ${res.status}`);
  return res.body as MessageView;
}

export const threadPath = (listingId: string, buyerId: string): string => `/v1/threads/${listingId}/${buyerId}/messages`;
