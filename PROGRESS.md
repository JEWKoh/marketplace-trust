# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: none. Part 1 (platform) is in progress. Batch 1.1 is done and ticked. Batch 1.2 is built but not ticked.
Branch: `part-1-platform`. Pull request: none yet (K-1.4.3 opens it).

Next step: read the CI result of K-1.2.2 first. Tick K-1.2.1 and K-1.2.2 in SPEC.md only if the
`test` job passes `tests/integration/db-roles.test.ts`. Then K-1.3.1 (web shell tests), K-1.3.2, K-1.4.1 to K-1.4.3.

Open problems:
- K-1.2.2 is not ticked: T-DAT-001 and T-DAT-002 need PostgreSQL and psql, which the sandbox lacks. They ran nowhere yet.
- `.github/workflows/ci.yml` has never run. Its check scripts pass locally, the job steps themselves ran only as read by the checks.
- `db/setup.sql` was parsed with pglast, never executed.
- Python is 3.11 in the sandbox, CI uses 3.12. The contract tests ran on 3.11 only.
- Contract bounds not fixed by SPEC.md (order feature ranges) are in DECISIONS.md D-50.
- Unfixed review findings: none. No review has run (the first is batch 2.1).

Last verified state (sandbox, 2026-12-20): 85 unit tests, 11 pytest tests, `tsc --noEmit` and `npm run check` pass.
Integration test `secret-scan` passes. `db-roles` fails here by design without a database (not skipped).
npm audit on the root package: 0 vulnerabilities. pip-audit on contracts/requirements.txt: none known.
