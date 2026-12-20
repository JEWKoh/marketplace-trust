import { randomBytes } from "node:crypto";
import { AppError } from "../../src/domain/errors.js";
import type { IdentityClient, PublicUser, Role, SessionUser } from "../../src/domain/ports.js";

export interface FakeAccount {
  userId: string;
  cookie: string;
  name: string;
  role: Role;
}

/** The fake of identity. It knows sessions by cookie and seed users by email, and it can be switched off. */
export class FakeIdentity implements IdentityClient {
  readonly accounts: FakeAccount[] = [];
  readonly calls: string[] = [];
  down = false;
  private counter = 0;

  addUser(role: Role = "buyer", name = "Test User", email?: string): FakeAccount & { email: string } {
    this.counter += 1;
    const account: FakeAccount = { userId: `user${this.counter}`, cookie: `session=${randomBytes(8).toString("hex")}`, name, role };
    this.accounts.push(account);
    const address = email ?? `user${this.counter}@example.test`;
    this.emails.set(address, account.userId);
    return { ...account, email: address };
  }

  private readonly emails = new Map<string, string>();

  async resolveSession(cookie: string): Promise<SessionUser> {
    this.calls.push("resolve");
    if (this.down) throw new AppError("E_UPSTREAM");
    const account = this.accounts.find((a) => a.cookie === cookie);
    if (account === undefined) throw new AppError("E_UNAUTHENTICATED");
    return { userId: account.userId, role: account.role, displayName: account.name, createdAt: "2026-01-01T00:00:00.000Z" };
  }

  async lookupSeedUser(email: string): Promise<{ id: string }> {
    if (this.down) throw new AppError("E_UPSTREAM");
    const id = this.emails.get(email);
    if (id === undefined) throw new AppError("E_NOT_FOUND");
    return { id };
  }

  async publicUser(id: string): Promise<PublicUser> {
    if (this.down) throw new AppError("E_UPSTREAM");
    const account = this.accounts.find((a) => a.userId === id);
    if (account === undefined) throw new AppError("E_NOT_FOUND");
    return { id: account.userId, displayName: account.name, role: account.role };
  }
}
