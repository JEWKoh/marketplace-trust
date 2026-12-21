import { randomBytes } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import type { Test } from "supertest";
import { callers, type Caller } from "../../src/config/env.js";
import type { OwnerClient, QueueRepository, Role, SourceService, SourceType } from "../../src/domain/ports.js";
import { createApp } from "../../src/routes/app.js";
import { ModerationService } from "../../src/services/moderation-service.js";
import { FakeIdentity } from "./fake-identity.js";
import { FakeOwners } from "./fake-owners.js";
import { MemoryQueueRepository } from "./memory-queue.js";

export interface Harness {
  app: Express;
  tokens: Record<Caller, string>;
  logs: string[];
  queue: QueueRepository;
  identity: FakeIdentity;
  owners: FakeOwners;
  service: ModerationService;
  clock: { now: number };
}

export interface TestApp extends Harness {
  store: MemoryQueueRepository;
}

export interface BuildOptions {
  limits?: { addressMax?: number; clientIpMax?: number };
  checkDatabase?: () => Promise<void>;
  owners?: OwnerClient;
  queue?: (store: MemoryQueueRepository) => QueueRepository;
}

/** Tokens are made fresh for every app (NF-ZT-07). */
export function makeTokens(): Record<Caller, string> {
  return Object.fromEntries(callers.map((c) => [c, randomBytes(24).toString("hex")])) as Record<Caller, string>;
}

/** The app on top of any queue store: the memory fake or PostgreSQL. Identity and the owners are always fakes. */
export function assembleApp(queue: QueueRepository, options: BuildOptions = {}): Harness {
  const tokens = makeTokens();
  const logs: string[] = [];
  const clock = { now: 1_800_000_000_000 };
  const identity = new FakeIdentity();
  const owners = new FakeOwners();
  const service = new ModerationService({ queue, identity, owners: options.owners ?? owners, now: () => new Date(clock.now) });
  const app = createApp({
    config: { tokens },
    service,
    checkDatabase: options.checkDatabase ?? (() => queue.ping()),
    log: (line) => logs.push(line),
    now: () => clock.now,
    ...(options.limits ? { limits: options.limits } : {}),
  });
  return { app, tokens, logs, queue, identity, owners, service, clock };
}

/** The app on top of the memory fake. */
export function buildTestApp(options: BuildOptions = {}): TestApp {
  const store = new MemoryQueueRepository();
  return { ...assembleApp(options.queue ? options.queue(store) : store, options), store };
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

/** Sends one request the way web or an owner service would. */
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
  name: string;
}

export function signedIn(t: Harness, role: Role = "moderator", name = "Mona Moderator"): Signed {
  const account = t.identity.addUser(role, name);
  return { userId: account.userId, cookie: account.cookie, name };
}

const idOf = (n: number): string => `3f2b8c1e-5a0d-4e7b-9c36-${String(n).padStart(12, "0")}`;

export interface SubmitBody {
  sourceType: SourceType;
  sourceId: string;
  text: string;
  status: "held" | "blocked" | "published";
  reason: string;
  priority: "normal" | "low";
  sourceService?: SourceService;
}

/** What an owner posts. `n` makes the source id. */
export function itemBody(n: number, overrides: Partial<SubmitBody> = {}): SubmitBody {
  return { sourceType: "listing", sourceId: idOf(n), text: `Held text ${n}`, status: "held", reason: "spam_model", priority: "normal", ...overrides };
}

export interface ItemView {
  id: string;
  sourceService: SourceService;
  sourceType: SourceType;
  sourceId: string;
  ownerStatus: string;
  priority: string;
  status: string;
  text: string;
  checks: Record<string, number>;
  reason: string;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  note: string | null;
}

/** An owner posts an item. Time moves on by one second so that items have an order. */
export async function submit(t: Harness, caller: SourceService, body: SubmitBody): Promise<ItemView> {
  t.clock.now += 1000;
  const res = await call(t, "post", "/internal/v1/queue", { caller, body });
  if (res.status !== 201 && res.status !== 200) throw new Error(`submit failed with ${res.status}`);
  return res.body as ItemView;
}

export const decisionPath = (id: string): string => `/v1/queue/${id}/decision`;
