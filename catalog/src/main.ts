import type { Server } from "node:http";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ConfigError, loadConfig, type Env } from "./config/env.js";
import { runMigrations } from "./migrate.js";
import { HttpIdentityClient } from "./repositories/http-identity-client.js";
import { HttpModerationClient } from "./repositories/http-moderation-client.js";
import { HttpTrustScorer } from "./repositories/http-trust-scorer.js";
import { PgListingRepository } from "./repositories/pg-listing-repository.js";
import { createApp } from "./routes/app.js";
import { listen } from "./server.js";
import { CatalogService } from "./services/catalog-service.js";
import { startQueueTimer } from "./services/queue-timer.js";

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
    io.err(`catalog: ${error.message}`);
    return { code: 1 };
  }
  const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
  // An idle connection that breaks (database restart) emits "error". Without a listener that ends the process.
  pool.on("error", () => io.err("catalog: a database connection was lost"));
  try {
    const client = await pool.connect();
    try {
      await runMigrations(client, { directory: migrationsDirectory });
    } finally {
      client.release();
    }
  } catch {
    io.err("catalog: the database is not reachable or a migration failed");
    await pool.end();
    return { code: 1 };
  }
  const listings = new PgListingRepository(pool);
  const service = new CatalogService({
    listings,
    identity: new HttpIdentityClient({ baseUrl: config.identityUrl, token: config.identityToken }),
    scorer: new HttpTrustScorer({ baseUrl: config.trustUrl, token: config.trustToken }),
    moderation: new HttpModerationClient({ baseUrl: config.moderationUrl, token: config.moderationToken }),
    now: () => new Date(),
    warn: (code) => io.err(`catalog: ${code}`),
  });
  const app = createApp({
    config,
    service,
    checkDatabase: () => listings.ping(),
    log: (line) => io.out(line),
    now: () => Date.now(),
  });
  const server = await listen(app, { host: config.host, port: config.port });
  // Held listings are scored again and sent to moderation every 60 seconds (F-CAT-09, D-67).
  const stopTimer = startQueueTimer(service, { onError: () => io.err("catalog: the resend of held listings failed") });
  server.once("close", () => {
    stopTimer();
    void pool.end();
  });
  io.out(JSON.stringify({ time: new Date().toISOString(), level: "info", message: "catalog listening" }));
  return { code: 0, server };
}
