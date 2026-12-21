import { randomBytes } from "node:crypto";
import { AppError } from "../../src/domain/errors.js";
import type { IdentityClient, Role, SessionUser } from "../../src/domain/ports.js";

export interface FakeAccount {
  userId: string;
  cookie: string;
  name: string;
  role: Role;
}

/** The fake of identity. It knows sessions by cookie and can be switched off. */
export class FakeIdentity implements IdentityClient {
  readonly accounts: FakeAccount[] = [];
  readonly calls: string[] = [];
  down = false;
  private counter = 0;

  addUser(role: Role = "buyer", name = "Test User"): FakeAccount {
    this.counter += 1;
    const account: FakeAccount = { userId: `user${this.counter}`, cookie: `session=${randomBytes(8).toString("hex")}`, name, role };
    this.accounts.push(account);
    return account;
  }

  async resolveSession(cookie: string): Promise<SessionUser> {
    this.calls.push("resolve");
    if (this.down) throw new AppError("E_UPSTREAM");
    const account = this.accounts.find((a) => a.cookie === cookie);
    if (account === undefined) throw new AppError("E_UNAUTHENTICATED");
    return { userId: account.userId, role: account.role, displayName: account.name, createdAt: "2026-01-01T00:00:00.000Z" };
  }
}
