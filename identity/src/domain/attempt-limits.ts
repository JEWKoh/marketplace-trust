import { RateLimiter, type LimitResult } from "./rate-limiter.js";

/** The sign-in and sign-up limits of SPEC.md section 4. */
export class AttemptLimits {
  private readonly signInByIp: RateLimiter;
  private readonly signInFailuresByEmail: RateLimiter;
  private readonly signUpByIp: RateLimiter;

  constructor(now: () => number) {
    this.signInByIp = new RateLimiter(now, 5, 60);
    this.signInFailuresByEmail = new RateLimiter(now, 10, 900);
    this.signUpByIp = new RateLimiter(now, 5, 60);
  }

  signUp(ip: string): LimitResult {
    return this.signUpByIp.hit(ip);
  }

  /** Counts the attempt for the client IP, then checks the failures already recorded for the email. */
  signIn(ip: string, email: string): LimitResult {
    const byIp = this.signInByIp.hit(ip);
    if (!byIp.allowed) return byIp;
    return this.signInFailuresByEmail.check(email.toLowerCase());
  }

  signInFailed(email: string): void {
    this.signInFailuresByEmail.record(email.toLowerCase());
  }
}
