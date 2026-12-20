import { AppError } from "../domain/errors.js";
import { seedEmailDomain } from "../domain/seed-accounts.js";
import type { AuthGateway, Role, UserRecord, UserRepository } from "../domain/ports.js";

export interface PublicUser {
  id: string;
  displayName: string;
  role: Role;
}

export interface SessionUser {
  userId: string;
  role: Role;
  displayName: string;
  createdAt: string;
}

export interface SignedIn {
  user: PublicUser;
  setCookies: string[];
}

function toSessionUser(record: UserRecord): SessionUser {
  return { userId: record.id, role: record.role, displayName: record.name, createdAt: record.createdAt.toISOString() };
}

/** The business rules of identity. It knows no HTTP and no SQL. */
export class IdentityService {
  private readonly auth: AuthGateway;
  private readonly users: UserRepository;

  constructor(deps: { auth: AuthGateway; users: UserRepository }) {
    this.auth = deps.auth;
    this.users = deps.users;
  }

  /** Every new account is a buyer. The role is not an input anywhere (F-IDN-01). */
  async signUp(input: { name: string; email: string; password: string }, origin: string): Promise<SignedIn> {
    const result = await this.auth.signUp(input, origin);
    return { user: { id: result.user.id, displayName: result.user.name, role: result.user.role }, setCookies: result.setCookies };
  }

  async signIn(input: { email: string; password: string }, origin: string): Promise<SignedIn> {
    const result = await this.auth.signIn(input, origin);
    return { user: { id: result.user.id, displayName: result.user.name, role: result.user.role }, setCookies: result.setCookies };
  }

  /** Returns the session and the role from the database. Nothing is cached, so a role change counts at once. */
  async resolve(cookie: string): Promise<SessionUser> {
    if (cookie === "") throw new AppError("E_UNAUTHENTICATED");
    const userId = await this.auth.sessionUserId(cookie);
    if (userId === null) throw new AppError("E_UNAUTHENTICATED");
    const record = await this.users.findById(userId);
    if (record === null) throw new AppError("E_UNAUTHENTICATED");
    return toSessionUser(record);
  }

  async signOut(cookie: string, origin: string): Promise<string[]> {
    return this.auth.signOut(cookie, origin);
  }

  /** A buyer becomes a seller, a seller stays one, a moderator is refused (F-IDN-04). */
  async becomeSeller(userId: string): Promise<SessionUser> {
    const record = await this.users.findById(userId);
    if (record === null) throw new AppError("E_UNAUTHENTICATED");
    if (record.role === "moderator") throw new AppError("E_FORBIDDEN");
    if (record.role === "buyer") await this.users.setRole(userId, "seller");
    const changed = await this.users.findById(userId);
    if (changed === null) throw new AppError("E_UNAUTHENTICATED");
    return toSessionUser(changed);
  }

  async publicUser(id: string): Promise<PublicUser> {
    const record = await this.users.findById(id);
    if (record === null) throw new AppError("E_NOT_FOUND");
    return { id: record.id, displayName: record.name, role: record.role };
  }

  /** For seed scripts. Only the reserved seed domain can be looked up, so real addresses cannot be probed. */
  async lookupSeedUser(email: string): Promise<{ id: string }> {
    if (!email.toLowerCase().endsWith(seedEmailDomain)) throw new AppError("E_NOT_FOUND");
    const record = await this.users.findByEmail(email);
    if (record === null) throw new AppError("E_NOT_FOUND");
    return { id: record.id };
  }
}
