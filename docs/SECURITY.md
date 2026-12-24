# Security

These are the rules the code follows, taken from [SPEC.md](../SPEC.md) (zero trust section, the security table and the rules NF-SEC-01 to NF-SEC-17 and NF-ZT-01 to NF-ZT-11) and the tests that check them. No security audit or penetration test was done, and the project makes no claim beyond what the tests show.

## Rules and where they are checked

| Rule | What the project does | Checked by |
|---|---|---|
| Validate every boundary | zod `strict()` objects for every route, every service response, local storage and URL parameters. Trust uses Pydantic with `extra="forbid"`. Unknown fields are rejected. | `<service>/tests/api/security.test.ts`, `trust/tests/api/test_platform_rules.py` |
| Parameterised SQL | SQL uses placeholders only. No string-built queries. | `<service>/tests/unit/static-checks.test.ts` |
| One database role per service | Each Node service has its own PostgreSQL schema and role that can reach only that schema. Trust has no database. | `tests/unit/db-setup.test.ts` |
| Bearer token on every internal call | One token per caller and callee pair (21 tokens, at least 32 characters), compared in constant time. Missing or wrong: 401. | `<service>/tests/api/zero-trust.test.ts`, `<service>/tests/unit/static-checks.test.ts` |
| Least privilege | A token may call only the endpoints listed for its link. The server decides the actor, and no body may carry an actor field. | `<service>/tests/api/zero-trust.test.ts` |
| Fail closed | A service with a missing or short token does not start. There is no bypass flag. A service response that fails its schema counts as unavailable, so the item stays held. | `<service>/tests/unit/config.test.ts` |
| Rate limits | In-memory limiters written in the repository: 600 requests per 60 seconds per address and 120 per 60 seconds per client IP, plus sign-in, sign-up and message limits. | `<service>/tests/unit/rate-limiter.test.ts` |
| Size caps | JSON bodies over 16384 bytes are refused before parsing. Field caps come from SPEC.md section 4. | `<service>/tests/api/security.test.ts` |
| Loopback and no CORS | Services listen on 127.0.0.1 and send no `Access-Control-Allow-Origin` header. Web compares `Origin` with `WEB_ORIGIN` on state-changing requests. | `<service>/tests/api/security.test.ts`, `web/tests/api/origin.test.ts` |
| Security headers | A small middleware sets `X-Content-Type-Options: nosniff` and `Cache-Control: no-store` on every response from the five Node services and trust. Web adds a Content Security Policy and `Referrer-Policy`. | `web/tests/api/headers.test.ts` |
| No internals in responses | Error bodies and logs use fixed messages with no stack, path, token or secret. | `<service>/tests/api/observability.test.ts`, `<service>/tests/api/security.test.ts` |
| No secrets in the repository | `.env.example` holds placeholders only. Tokens live in environment variables and never in a `NEXT_PUBLIC_` variable. | `tests/unit/secret-scan.test.ts`, `npm run check:secrets` |
| No dynamic code | Static checks refuse `eval`, `new Function`, `child_process`, built file paths and `dangerouslySetInnerHTML` in web. | `tests/unit/check-boundaries.test.ts` (runs `scripts/check-boundaries.mjs`) |
| Prompt-like text is data | Text that looks like an instruction is stored unchanged and never run. The models never execute text. | `trust/tests/unit/test_static_checks.py` |

## Not covered

- The injection guard protects no live language model, and its recall is low. See [LIMITATIONS.md](LIMITATIONS.md).
- Vulnerability scans (`npm audit`, `pip-audit`) run in CI and are reported. A finding is never fixed by an automatic upgrade.
- The PostgreSQL-backed tests and the browser tests cannot run in every environment. They run in GitHub Actions.
