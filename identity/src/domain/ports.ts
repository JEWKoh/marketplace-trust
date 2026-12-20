export const roles = ["buyer", "seller", "moderator"] as const;
export type Role = (typeof roles)[number];

export interface UserRecord {
  id: string;
  name: string;
  role: Role;
  createdAt: Date;
}

/** The user table. One implementation for PostgreSQL and one fake for tests (NF-COD-01). */
export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  setRole(id: string, role: Role): Promise<void>;
  countByRole(): Promise<Record<Role, number>>;
  ping(): Promise<void>;
}

export interface AuthResult {
  user: { id: string; name: string; role: Role };
  /** Set-Cookie header values for web to pass on to the browser. */
  setCookies: string[];
}

/** What identity needs from Better Auth. Better Auth stays behind this interface (design.md section 1). */
export interface AuthGateway {
  signUp(input: { name: string; email: string; password: string }, origin: string): Promise<AuthResult>;
  signIn(input: { email: string; password: string }, origin: string): Promise<AuthResult>;
  signOut(cookie: string, origin: string): Promise<string[]>;
  sessionUserId(cookie: string): Promise<string | null>;
}
