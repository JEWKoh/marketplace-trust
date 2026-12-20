import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ConfigError, loadAuthSettings, loadSeedPassword, type Env } from "./config/env.js";
import type { AuthGateway, UserRepository } from "./domain/ports.js";
import { seedAccounts } from "./domain/seed-accounts.js";
import { BetterAuthGateway, createAuth } from "./repositories/better-auth.js";
import { PgUserRepository } from "./repositories/user-repository.js";

export interface SeedDeps {
  env: Env;
  auth: AuthGateway;
  users: UserRepository;
  webOrigin: string;
  out: (line: string) => void;
  err: (line: string) => void;
}

/**
 * Creates the 7 seed accounts. The password comes from SEED_PASSWORD and is never printed (NF-SEC-12).
 * A second run changes nothing. Returns the exit code.
 */
export async function runSeed(deps: SeedDeps): Promise<number> {
  let password: string;
  try {
    password = loadSeedPassword(deps.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    deps.err(`identity seed: ${error.message}`);
    return 1;
  }
  let created = 0;
  let present = 0;
  for (const account of seedAccounts) {
    const existing = await deps.users.findByEmail(account.email);
    if (existing === null) {
      const result = await deps.auth.signUp({ name: account.name, email: account.email, password }, deps.webOrigin);
      if (account.role !== "buyer") await deps.users.setRole(result.user.id, account.role);
      created += 1;
    } else {
      if (existing.role !== account.role) await deps.users.setRole(existing.id, account.role);
      present += 1;
    }
  }
  deps.out(`identity seed: ${created} accounts created, ${present} already present`);
  return 0;
}

async function runFromCommandLine(): Promise<number> {
  const env = process.env;
  try {
    loadSeedPassword(env);
    const settings = loadAuthSettings(env);
    const pool = new pg.Pool({ connectionString: settings.databaseUrl, max: 2 });
    try {
      const auth = createAuth({ secret: settings.authSecret, baseUrl: settings.authUrl, webOrigin: settings.webOrigin, database: pool });
      return await runSeed({
        env,
        auth: new BetterAuthGateway(auth),
        users: new PgUserRepository(pool),
        webOrigin: settings.webOrigin,
        out: (line) => process.stdout.write(`${line}\n`),
        err: (line) => process.stderr.write(`${line}\n`),
      });
    } finally {
      await pool.end();
    }
  } catch (error) {
    process.stderr.write(`identity seed: ${error instanceof ConfigError ? error.message : "failed"}\n`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runFromCommandLine();
}
