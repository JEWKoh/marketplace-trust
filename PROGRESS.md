# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: none fully. Part 1 (platform) is built; K-1.1.x, K-1.4.1 and K-1.4.2 are ticked.
Branch: `part-1-platform`. Pull request: #2 (https://github.com/JEWKoh/marketplace-trust/pull/2), open into `main`.

Next step: Part 2 batch 2.2 (identity service tests, K-2.2.1). Batch 2.1 review is done: no Critical or Required findings, so no code changed.

Open problems:
- K-1.2.1, K-1.2.2: `tests/integration/db-roles.test.ts` (T-DAT-001, T-DAT-002) needs PostgreSQL and psql. Only GitHub Actions can run it. `db/setup.sql` was parsed, never executed.
- K-1.3.1, K-1.3.2: 5 Playwright tests (T-WEB-002, T-WEB-003, T-A11Y-003, T-A11Y-004, T-A11Y-007) did not run, the Chromium download fails in the sandbox.
- Done-when items for CI, schemas and roles, and the web banner on every page stay unticked for the same reason. `ci.yml` has never run.
- Python is 3.11 here, CI uses 3.12. Contract bounds not fixed by SPEC.md are in DECISIONS.md D-50.
- Coverage is below target nowhere: web `src/` 95% statements, 87% branches (target 70%). Untested: `src/app/layout.tsx` and `src/server/config/web.ts` (only e2e or build reach them).
- Not covered by unit tests: the security header middleware branches, `cart-store` line 43.

Last verified (sandbox): root 86 vitest pass, 4 db-roles tests fail by design without a database; 11 pytest, tsc and `npm run check` pass.
Web: 86 tests, typecheck, lint and build pass. npm audit root and web: 0 vulnerabilities. pip-audit contracts: none known. No package upgraded.
Part 1 review (batch 2.1), unfixed, all Optional or Nit:
- Optional: `web/src/server/clients/service-call.ts:56` forwards the cookie without the 4096 character cap (SPEC.md s4); add it in K-2.3.2, where the cookie is first used.
- Optional: `service-call.ts:69` reads the whole response body with no size cap.
- Optional: `web/src/server/http.ts:20-37` checks Origin but not the 16384 byte body size first (SPEC.md check order); add with the first route handler in Part 2 web.
- Nit: `web/src/server/config/web.ts:6` throws on an invalid WEB_ORIGIN; the error is not an error body.
- Nit: `web/src/features/account/components/SignInForm.tsx:17` has no 128 character password cap; Part 2 sign-up form owns it.
