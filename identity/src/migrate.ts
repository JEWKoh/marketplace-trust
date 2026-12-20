import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type pg from "pg";

const lockKey = 7_342_001;

/** Applies the numbered SQL files that are missing, in order, one transaction each (D-22). Returns the names applied. */
export async function runMigrations(client: pg.Client | pg.PoolClient, options: { directory: string; schema?: string }): Promise<string[]> {
  if (options.schema) await client.query("SELECT set_config('search_path', $1, false)", [options.schema]);
  await client.query("SELECT pg_advisory_lock($1)", [lockKey]);
  try {
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = await client.query<{ version: string; checksum: string }>("SELECT version, checksum FROM schema_migrations");
    const applied = new Map(done.rows.map((row) => [row.version, row.checksum]));
    const files = fs.readdirSync(options.directory).filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
    const sources = new Map<string, { sql: string; checksum: string }>();
    for (const name of files) {
      const sql = fs.readFileSync(path.join(options.directory, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      if (applied.has(name) && applied.get(name) !== checksum) throw new Error(`Migration ${name} changed after it was applied`);
      sources.set(name, { sql, checksum });
    }
    const newlyApplied: string[] = [];
    for (const [name, source] of sources) {
      if (applied.has(name)) continue;
      await client.query("BEGIN");
      try {
        await client.query(source.sql);
        await client.query("INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)", [name, source.checksum]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      newlyApplied.push(name);
    }
    return newlyApplied;
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [lockKey]);
  }
}
