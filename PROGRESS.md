# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: none fully. Part 1 (platform) is built; K-1.1.x, K-1.4.1 and K-1.4.2 are ticked.
Branch: `part-1-platform`. Pull request: #2 (https://github.com/JEWKoh/marketplace-trust/pull/2), open into `main`.

Next step: Part 2 batch 2.4 (coverage and scan report, K-2.4.1). Batches 2.1 (review), 2.2 (identity service) and 2.3 (web pages) are done.

Open problems:
- K-2.2.x: `identity/tests/integration/database.test.ts` (T-DAT-005, T-DAT-006, and the user store suite on PostgreSQL: T-COD-002, T-SEC-003, T-COD-004) needs PostgreSQL. Only GitHub Actions can run it. `identity/migrations/001_better_auth.sql` never ran on PostgreSQL (D-54).
- K-1.2.1, K-1.2.2: `tests/integration/db-roles.test.ts` (T-DAT-001, T-DAT-002) needs PostgreSQL and psql. Only GitHub Actions can run it. `db/setup.sql` was parsed, never executed.
- K-1.3.1, K-1.3.2, K-2.3.1: Playwright tests did not run, the Chromium download fails in the sandbox: T-WEB-002, T-WEB-003, T-A11Y-003, T-A11Y-004, T-A11Y-007, and T-WEB-004, T-WEB-006 (`tests/e2e/identity-pages.spec.ts`, also needs identity and PostgreSQL running).
- Done-when items for CI, schemas and roles, and the web banner on every page stay unticked for the same reason. `ci.yml` has never run.
- Python is 3.11 here, CI uses 3.12. Contract bounds not fixed by SPEC.md are in DECISIONS.md D-50.
- Web coverage `src/` 95% statements, 87% branches (target 70%). Untested: `layout.tsx`, `config/web.ts`, security header middleware branches, `cart-store` line 43.

Last verified (sandbox): root 85 vitest pass (db-roles needs PostgreSQL); identity 71 pass, database.test.ts needs PostgreSQL; 11 pytest, tsc, `npm run check` pass.
Web: 139 tests, typecheck, lint and build pass. npm audit root and web: 0 vulnerabilities. pip-audit contracts: none known. No package upgraded.
Part 1 review (batch 2.1): the cookie cap (4096), the 128 character password cap and the 16384 byte body check are fixed in K-2.3.2. Still open, Optional or Nit:
- Optional: `web/src/server/clients/service-call.ts` reads the whole response body with no size cap.
- Nit: `web/src/server/config/web.ts:6` throws on an invalid WEB_ORIGIN; the error is not an error body.
