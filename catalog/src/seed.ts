import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ConfigError, loadSeedSettings, type Env } from "./config/env.js";
import { AppError } from "./domain/errors.js";
import type { IdentityClient, ListingRepository, SeedListing } from "./domain/ports.js";
import { seedCategories, seedListings, seedSellers } from "./domain/seed-data.js";
import { HttpIdentityClient } from "./repositories/http-identity-client.js";
import { PgListingRepository } from "./repositories/pg-listing-repository.js";

export interface SeedDeps {
  env: Env;
  identity: IdentityClient;
  listings: ListingRepository;
  now: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

/**
 * Creates the 4 categories and 12 published listings of the 4 seeded sellers. Seller ids come from identity by
 * seed email. Everything is looked up before anything is written, and the rows go in one transaction, so a
 * failure writes nothing. A second run changes nothing (the listing ids are fixed). Returns the exit code.
 */
export async function runSeed(deps: SeedDeps): Promise<number> {
  try {
    loadSeedSettings(deps.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    deps.err(`catalog seed: ${error.message}`);
    return 1;
  }
  const sellers = new Map<string, { id: string; name: string }>();
  try {
    for (const seller of seedSellers) {
      const found = await deps.identity.lookupSeedUser(seller.email);
      const user = await deps.identity.publicUser(found.id);
      sellers.set(seller.email, { id: user.id, name: user.displayName });
    }
  } catch (error) {
    deps.err(`catalog seed: identity could not give the seed sellers (${error instanceof AppError ? error.code : "failed"}). Run the identity seed first.`);
    return 1;
  }
  const base = deps.now().getTime();
  const rows: SeedListing[] = seedListings.map((template, index) => {
    const seller = sellers.get(template.sellerEmail);
    if (seller === undefined) throw new Error("A seed listing names an unknown seller");
    return {
      id: template.id,
      sellerId: seller.id,
      sellerName: seller.name,
      title: template.title,
      description: template.description,
      priceCents: template.priceCents,
      categorySlug: template.categorySlug,
      pictureKey: template.pictureKey,
      // One minute apart, so that the home feed has a clear order.
      createdAt: new Date(base - (index + 1) * 60_000),
    };
  });
  const added = await deps.listings.saveSeed(seedCategories, rows);
  deps.out(`catalog seed: ${added.categories} categories and ${added.listings} listings created`);
  return 0;
}

async function runFromCommandLine(): Promise<number> {
  const env = process.env;
  try {
    const settings = loadSeedSettings(env);
    const pool = new pg.Pool({ connectionString: settings.databaseUrl, max: 2 });
    try {
      return await runSeed({
        env,
        identity: new HttpIdentityClient({ baseUrl: settings.identityUrl, token: settings.identityToken }),
        listings: new PgListingRepository(pool),
        now: () => new Date(),
        out: (line) => process.stdout.write(`${line}\n`),
        err: (line) => process.stderr.write(`${line}\n`),
      });
    } finally {
      await pool.end();
    }
  } catch (error) {
    process.stderr.write(`catalog seed: ${error instanceof ConfigError ? error.message : "failed"}\n`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runFromCommandLine();
}
