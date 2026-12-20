import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ConfigError, loadSeedSettings, type Env } from "./config/env.js";
import { AppError } from "./domain/errors.js";
import type { CatalogClient, IdentityClient, OrderLineRecord, OrderRepository, SeedOrder } from "./domain/ports.js";
import { seedAddress, seedBuyers, seedOrders } from "./domain/seed-data.js";
import { HttpCatalogClient } from "./repositories/http-catalog-client.js";
import { HttpIdentityClient } from "./repositories/http-identity-client.js";
import { PgOrderRepository } from "./repositories/pg-order-repository.js";

export interface SeedDeps {
  env: Env;
  identity: IdentityClient;
  catalog: CatalogClient;
  orders: OrderRepository;
  now: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

/**
 * Creates the 6 confirmed orders of the 2 seeded buyers. Buyer ids and names come from identity by seed email, and
 * seller ids and prices from catalog by the fixed ids of the seeded listings. Everything is looked up before anything
 * is written, and the rows go in one transaction, so a failure writes nothing. A second run changes nothing (the
 * order ids are fixed). Returns the exit code.
 */
export async function runSeed(deps: SeedDeps): Promise<number> {
  try {
    loadSeedSettings(deps.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    deps.err(`orders seed: ${error.message}`);
    return 1;
  }
  const buyers = new Map<string, { id: string; name: string }>();
  try {
    for (const buyer of seedBuyers) {
      const found = await deps.identity.lookupSeedUser(buyer.email);
      const user = await deps.identity.publicUser(found.id);
      buyers.set(buyer.email, { id: user.id, name: user.displayName });
    }
  } catch (error) {
    deps.err(`orders seed: identity could not give the seed buyers (${error instanceof AppError ? error.code : "failed"}). Run the identity seed first.`);
    return 1;
  }
  const lines = new Map<string, Omit<OrderLineRecord, "quantity">>();
  try {
    for (const listingId of new Set(seedOrders.flatMap((order) => order.lines.map((line) => line.listingId)))) {
      const listing = await deps.catalog.listing(listingId);
      if (listing === null) {
        deps.err("orders seed: catalog does not know a seed listing. Run the catalog seed first.");
        return 1;
      }
      lines.set(listingId, { listingId, sellerId: listing.sellerId, title: listing.title, unitPriceCents: listing.priceCents });
    }
  } catch (error) {
    deps.err(`orders seed: catalog could not give the seed listings (${error instanceof AppError ? error.code : "failed"}). Run the catalog seed first.`);
    return 1;
  }
  const base = deps.now().getTime();
  const rows: SeedOrder[] = seedOrders.map((template, index) => {
    const buyer = buyers.get(template.buyerEmail);
    if (buyer === undefined) throw new Error("A seed order names an unknown buyer");
    const orderLines = template.lines.map((line): OrderLineRecord => {
      const snapshot = lines.get(line.listingId);
      if (snapshot === undefined) throw new Error("A seed order names an unknown listing");
      return { ...snapshot, quantity: line.quantity };
    });
    return {
      id: template.id,
      buyerId: buyer.id,
      buyerName: buyer.name,
      totalCents: orderLines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0),
      address: { name: buyer.name, ...seedAddress },
      lines: orderLines,
      // One day apart, so that the history has a clear order.
      createdAt: new Date(base - (index + 1) * 86_400_000),
    };
  });
  const added = await deps.orders.saveSeed(rows);
  deps.out(`orders seed: ${added.orders} orders created`);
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
        catalog: new HttpCatalogClient({ baseUrl: settings.catalogUrl, token: settings.catalogToken }),
        orders: new PgOrderRepository(pool),
        now: () => new Date(),
        out: (line) => process.stdout.write(`${line}\n`),
        err: (line) => process.stderr.write(`${line}\n`),
      });
    } finally {
      await pool.end();
    }
  } catch (error) {
    process.stderr.write(`orders seed: ${error instanceof ConfigError ? error.message : "failed"}\n`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runFromCommandLine();
}
