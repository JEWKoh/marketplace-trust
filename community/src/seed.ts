import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ConfigError, loadConfig, type Env } from "./config/env.js";
import { AppError } from "./domain/errors.js";
import type { IdentityClient, SessionUser } from "./domain/ports.js";
import { seedBuyers, seedReviews } from "./domain/seed-data.js";
import { HttpCatalogClient } from "./repositories/http-catalog-client.js";
import { HttpIdentityClient } from "./repositories/http-identity-client.js";
import { HttpModerationClient } from "./repositories/http-moderation-client.js";
import { HttpOrdersClient } from "./repositories/http-orders-client.js";
import { HttpTrustScorer } from "./repositories/http-trust-scorer.js";
import { PgMessageRepository } from "./repositories/pg-message-repository.js";
import { PgReviewRepository } from "./repositories/pg-review-repository.js";
import { CommunityService } from "./services/community-service.js";

export interface SeedDeps {
  env: Env;
  identity: IdentityClient;
  /** The normal service, so every seeded review goes through orders, trust and moderation like a review from the web. */
  service: Pick<CommunityService, "createReview">;
  out: (line: string) => void;
  err: (line: string) => void;
}

/**
 * Creates the 8 seeded reviews. Buyer ids and names come from identity by seed email, and every review is written with
 * the normal path (eligibility from orders, scoring by trust), so one of them is sent to moderation at low priority.
 * The buyers are looked up before anything is written. A review that already exists (E_CONFLICT) is left alone, so a
 * second run changes nothing and a run that stopped half way is finished by the next one. Returns the exit code.
 */
export async function runSeed(deps: SeedDeps): Promise<number> {
  try {
    loadConfig(deps.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    deps.err(`community seed: ${error.message}`);
    return 1;
  }
  const buyers = new Map<string, SessionUser>();
  try {
    for (const buyer of seedBuyers) {
      const found = await deps.identity.lookupSeedUser(buyer.email);
      const user = await deps.identity.publicUser(found.id);
      buyers.set(buyer.email, { userId: user.id, role: user.role, displayName: user.displayName, createdAt: new Date(0).toISOString() });
    }
  } catch (error) {
    deps.err(`community seed: identity could not give the seed buyers (${error instanceof AppError ? error.code : "failed"}). Run the identity seed first.`);
    return 1;
  }
  let created = 0;
  let existing = 0;
  for (const template of seedReviews) {
    const session = buyers.get(template.buyerEmail);
    if (session === undefined) throw new Error("A seed review names an unknown buyer");
    try {
      await deps.service.createReview(session, { listingId: template.listingId, stars: template.stars, body: template.body });
      created += 1;
    } catch (error) {
      if (error instanceof AppError && error.code === "E_CONFLICT") {
        existing += 1;
        continue;
      }
      deps.err(`community seed: a review could not be created (${error instanceof AppError ? error.code : "failed"}). Run the catalog and orders seeds first and start trust.`);
      return 1;
    }
  }
  deps.out(`community seed: ${created} reviews created, ${existing} already there`);
  return 0;
}

async function runFromCommandLine(): Promise<number> {
  const env = process.env;
  try {
    const config = loadConfig(env);
    const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 2 });
    try {
      const identity = new HttpIdentityClient({ baseUrl: config.identityUrl, token: config.identityToken });
      const service = new CommunityService({
        messages: new PgMessageRepository(pool),
        reviews: new PgReviewRepository(pool),
        identity,
        catalog: new HttpCatalogClient({ baseUrl: config.catalogUrl, token: config.catalogToken }),
        orders: new HttpOrdersClient({ baseUrl: config.ordersUrl, token: config.ordersToken }),
        scorer: new HttpTrustScorer({ baseUrl: config.trustUrl, token: config.trustToken }),
        moderation: new HttpModerationClient({ baseUrl: config.moderationUrl, token: config.moderationToken }),
        now: () => new Date(),
      });
      return await runSeed({ env, identity, service, out: (line) => process.stdout.write(`${line}\n`), err: (line) => process.stderr.write(`${line}\n`) });
    } finally {
      await pool.end();
    }
  } catch (error) {
    process.stderr.write(`community seed: ${error instanceof ConfigError ? error.message : "failed"}\n`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runFromCommandLine();
}
