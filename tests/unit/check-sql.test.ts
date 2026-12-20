import { describe, expect, it } from "vitest";
import { checkMigrations, checkQueries } from "../../scripts/check-boundaries.mjs";

const file = (path: string, text: string): { path: string; text: string } => ({ path, text });

describe("no cross-schema joins or keys (NF-DAT-02)", () => {
  it("T-DAT-003 a migration that names another schema or a foreign key into it fails", () => {
    const bad = [
      file("catalog/migrations/001_a.sql", "ALTER TABLE listings ADD FOREIGN KEY (seller_id) REFERENCES identity.users (id);"),
      file("orders/migrations/002_b.sql", 'CREATE VIEW v AS SELECT * FROM "catalog"."listings";'),
      file("community/migrations/003_c.sql", "SELECT * FROM moderation.queue_items;"),
    ];
    for (const migration of bad) {
      const result = checkMigrations([migration]);
      expect(result.ok, migration.path).toBe(false);
      expect(result.failures[0]?.file).toBe(migration.path);
    }
  });

  it("T-DAT-003 a migration that only names its own schema passes", () => {
    const own = file(
      "catalog/migrations/001_listings.sql",
      "-- identity.users is only mentioned in this comment\nCREATE TABLE catalog.listings (id uuid PRIMARY KEY, seller_id uuid NOT NULL);\n",
    );
    expect(checkMigrations([own]).ok).toBe(true);
  });

  it("T-DAT-004 a query string that names another schema fails", () => {
    const bad = file(
      "catalog/src/repositories/listing-repository.ts",
      'await pool.query("SELECT u.id FROM identity.users u JOIN listings l ON l.seller_id = u.id");\n',
    );
    const result = checkQueries([bad]);
    expect(result.ok).toBe(false);
    expect(result.failures[0]?.file).toBe("catalog/src/repositories/listing-repository.ts");
    const template = file("orders/src/repositories/order-repository.ts", "await pool.query(`INSERT INTO catalog.listings (id) VALUES ($1)`, [id]);\n");
    expect(checkQueries([template]).ok).toBe(false);
  });

  it("T-DAT-004 own schema, plain text and comments pass", () => {
    const good = file(
      "catalog/src/repositories/listing-repository.ts",
      '// identity.users is not read here\nawait pool.query("SELECT id FROM catalog.listings WHERE id = $1", [id]);\nconst note = "ask identity.service for the name";\n',
    );
    expect(checkQueries([good]).ok).toBe(true);
  });
});
