import type pg from "pg";
import { roles, type Role, type UserRecord, type UserRepository } from "../domain/ports.js";

interface UserRow {
  id: string;
  name: string;
  role: string;
  createdAt: Date;
}

function toRole(value: string): Role {
  const found = roles.find((role) => role === value);
  if (found === undefined) throw new Error("A user row has an unknown role");
  return found;
}

function toRecord(row: UserRow): UserRecord {
  return { id: row.id, name: row.name, role: toRole(row.role), createdAt: new Date(row.createdAt) };
}

/** The user table in the identity schema. Every statement uses placeholders (NF-SEC-02). */
export class PgUserRepository implements UserRepository {
  constructor(private readonly pool: pg.Pool) {}

  async findById(id: string): Promise<UserRecord | null> {
    const result = await this.pool.query<UserRow>('SELECT id, name, role, "createdAt" FROM "user" WHERE id = $1', [id]);
    const row = result.rows[0];
    return row ? toRecord(row) : null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const result = await this.pool.query<UserRow>('SELECT id, name, role, "createdAt" FROM "user" WHERE email = $1', [email.toLowerCase()]);
    const row = result.rows[0];
    return row ? toRecord(row) : null;
  }

  async setRole(id: string, role: Role): Promise<void> {
    await this.pool.query('UPDATE "user" SET role = $1, "updatedAt" = now() WHERE id = $2', [role, id]);
  }

  async countByRole(): Promise<Record<Role, number>> {
    const result = await this.pool.query<{ role: string; total: number }>('SELECT role, count(*)::int AS total FROM "user" GROUP BY role');
    const counts: Record<Role, number> = { buyer: 0, seller: 0, moderator: 0 };
    for (const row of result.rows) counts[toRole(row.role)] = row.total;
    return counts;
  }

  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }
}
