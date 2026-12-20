# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: none fully. Part 1 (platform) is built; K-1.1.x, K-1.4.1 and K-1.4.2 are ticked.
Branch: `part-1-platform`. Pull request: number unknown, not yet opened by this session (K-1.4.3 stays unticked until it is).

Next step: start the next session with the senior review of the Part 1 pull request (batch 2.1), then Part 2 batch 2.2.

Open problems (unticked because their tests have not run here):
- K-1.2.1, K-1.2.2: `tests/integration/db-roles.test.ts` (T-DAT-001, T-DAT-002) needs PostgreSQL and psql. Only GitHub Actions can run it. `db/setup.sql` was parsed, never executed.
- K-1.3.1, K-1.3.2: 5 Playwright tests (T-WEB-002, T-WEB-003, T-A11Y-003, T-A11Y-004, T-A11Y-007) did not run, the Chromium download fails in the sandbox.
- Done-when items for CI, schemas and roles, and the web banner on every page stay unticked for the same reason. `ci.yml` has never run.
- Python is 3.11 here, CI uses 3.12. Contract bounds not fixed by SPEC.md are in DECISIONS.md D-50.
- Coverage is below target nowhere: web `src/` 95% statements, 87% branches (target 70%). Untested: `src/app/layout.tsx` and `src/server/config/web.ts` (only e2e or build reach them).
- Not covered by unit tests: the security header middleware branches, `cart-store` line 43.

Last verified (sandbox): root 86 vitest pass, 4 db-roles tests fail by design without a database; 11 pytest, tsc and `npm run check` pass.
Web: 86 tests, typecheck, lint and build pass. npm audit root and web: 0 vulnerabilities. pip-audit contracts: none known. No package upgraded.
No findings from a review yet (the first is batch 2.1).
