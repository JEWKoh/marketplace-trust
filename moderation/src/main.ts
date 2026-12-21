import type { Server } from "node:http";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ConfigError, loadConfig, type Env } from "./config/env.js";
import { runMigrations } from "./migrate.js";
import { HttpIdentityClient } from "./repositories/http-identity-client.js";
import { HttpOwnerClient } from "./repositories/http-owner-client.js";
import { PgQueueRepository } from "./repositories/pg-queue-repository.js";
import { createApp } from "./routes/app.js";
import { listen } from "./server.js";
import { ModerationService } from "./services/moderation-service.js";

export interface Output {
  out: (line: string) => void;
  err: (line: string) => void;
}

const migrationsDirectory = fileURLToPath(new URL("../migrations", import.meta.url));

/** Starts the service. A bad configuration returns code 1 before anything else happens (NF-ZT-06). */
export async function main(env: Env, io: Output): Promise<{ code: number; server?: Server }> {
  let config;
  try {
    config = loadConfig(env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    io.err(`moderation: ${error.message}`);
    return { code: 1 };
  }
  const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
  // An idle connection that breaks (database restart) emits "error". Without a listener that ends the process.
  pool.on("error", () => io.err("moderation: a database connection was lost"));
  try {
    const client = await pool.connect();
    try {
      await runMigrations(client, { directory: migrationsDirectory });
    } finally {
      client.release();
    }
  } catch {
    io.err("moderation: the database is not reachable or a migration failed");
    await pool.end();
    return { code: 1 };
  }
  const queue = new PgQueueRepository(pool);
  const service = new ModerationService({
    queue,
    identity: new HttpIdentityClient({ baseUrl: config.identityUrl, token: config.identityToken }),
    owners: new HttpOwnerClient({
      catalog: { baseUrl: config.catalogUrl, token: config.catalogToken },
      community: { baseUrl: config.communityUrl, token: config.communityToken },
      orders: { baseUrl: config.ordersUrl, token: config.ordersToken },
    }),
    now: () => new Date(),
  });
  const app = createApp({
    config,
    service,
    checkDatabase: () => queue.ping(),
    log: (line) => io.out(line),
    now: () => Date.now(),
  });
  const server = await listen(app, { host: config.host, port: config.port });
  server.once("close", () => {
    void pool.end();
  });
  io.out(JSON.stringify({ time: new Date().toISOString(), level: "info", message: "moderation listening" }));
  return { code: 0, server };
}
