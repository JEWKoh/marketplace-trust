# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: Part 2 (identity), built, pull request #3 open into `main` (https://github.com/JEWKoh/marketplace-trust/pull/3). Part 1 is pull request #2, merged into `main`.
Branch: `part-2-identity`. Pull request: #3 (open into `main`).
Part 1 senior review (batch 2.1): done in this branch, no Critical or Required findings, two Optional findings fixed, one Optional and one Nit left unfixed.
Next step: check that pull request #3 is merged into `main` (if not, hard stop, rule 3). Then run the senior review of pull request #3 (batch 3.1, not yet done). Then build Part 3 (catalog) from batch 3.2.

Open problems: tests that cannot run here (only GitHub Actions can run them; `ci.yml` has never run):
- PostgreSQL only: `tests/integration/db-roles.test.ts` (T-DAT-001, T-DAT-002), `identity/tests/integration/database.test.ts` (T-DAT-005, T-DAT-006, user store suite). `db/setup.sql` and `identity/migrations/001_better_auth.sql` were never executed (D-54).
- Playwright (Chromium download fails): T-WEB-002, T-WEB-003, T-A11Y-003, T-A11Y-004, T-A11Y-007, and T-WEB-004, T-WEB-006 (`tests/e2e/identity-pages.spec.ts`, also needs identity and PostgreSQL).
- Unticked for that reason: Part 1 done-when items for CI, schemas and roles, web banner; Part 2 sign-up flow, seed and identity-down items.

Unfixed Part 1 review findings: Optional: `web/src/server/clients/service-call.ts` reads the whole response body with no size cap. Nit: `web/src/server/config/web.ts:6` throws on an invalid WEB_ORIGIN, not an error body.
`ci.yml` changed in the identity commit (edf77b2): identity install, test and audit steps added, none removed (D-54).
Python is 3.11 here, CI uses 3.12. pydantic installed with `pip install --target`; 11 pytest pass.

Coverage (targets SPEC.md 11.1): identity src 94.5% statements, 89.7% branches (target 90% domain, 80% handlers); web src 95.5% (target 70%).
Untested: identity `better-auth.ts` lines 44-45, 77 and `identity-service.ts` 54-65; web `session.ts` (44% lines), `layout.tsx`, `config/web.ts`.
Audit: npm audit root, identity, web 0 vulnerabilities; pip-audit contracts none known. No package upgraded.
Verified here: root vitest (db-roles fails by design), identity unit and api, web tests, tsc, `npm run check`.
