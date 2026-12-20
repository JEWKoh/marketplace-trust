import type { Role, UserRecord, UserRepository } from "../../src/domain/ports.js";

/** Rows as Better Auth's memory adapter keeps them. The adapter needs the four tables to exist. */
export type MemoryRow = Record<string, unknown>;
export interface MemoryDb {
  user: MemoryRow[];
  session: MemoryRow[];
  account: MemoryRow[];
  verification: MemoryRow[];
}

export function createMemoryDb(): MemoryDb {
  return { user: [], session: [], account: [], verification: [] };
}

function toRecord(row: MemoryRow): UserRecord {
  return {
    id: String(row["id"]),
    name: String(row["name"]),
    role: row["role"] as Role,
    createdAt: new Date(row["createdAt"] as string | Date),
  };
}

/** The fake of the user repository. It reads the same rows that Better Auth writes. */
export class MemoryUserRepository implements UserRepository {
  constructor(private readonly db: MemoryDb) {}

  async findById(id: string): Promise<UserRecord | null> {
    const row = this.db.user.find((r) => r["id"] === id);
    return row ? toRecord(row) : null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = this.db.user.find((r) => r["email"] === email.toLowerCase());
    return row ? toRecord(row) : null;
  }

  async setRole(id: string, role: Role): Promise<void> {
    const row = this.db.user.find((r) => r["id"] === id);
    if (row) row["role"] = role;
  }

  async countByRole(): Promise<Record<Role, number>> {
    const counts: Record<Role, number> = { buyer: 0, seller: 0, moderator: 0 };
    for (const row of this.db.user) counts[row["role"] as Role] += 1;
    return counts;
  }

  async ping(): Promise<void> {}
}

/** A repository whose lookups fail, to test that errors never reach the caller. */
export function failingUsers(db: MemoryDb, message: string): UserRepository {
  const real = new MemoryUserRepository(db);
  return {
    findById: async () => {
      throw new Error(message);
    },
    findByEmail: (email) => real.findByEmail(email),
    setRole: (id, role) => real.setRole(id, role),
    countByRole: () => real.countByRole(),
    ping: () => real.ping(),
  };
}
