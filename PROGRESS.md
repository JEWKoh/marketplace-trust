# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: Part 3 (catalog and web catalog pages), built; the review of it is addressed. Parts 1 and 2 are pull requests #2 and #3.
Branch: `part-3-catalog`. Pull request: number pending owner (not opened from the sandbox).
Next step: senior review of the Part 3 pull request (batch 4.1), then build Part 4 (orders).
Review fix (D-58): a seller can edit only a published, unarchived listing; blocked, held and archived give E_CONFLICT (T-CAT-031). Spec self-review of Part 3: gaps fixed (D-56). `web/next.config.mjs` got one turbopack.resolveAlias entry (D-57). `ci.yml` got additive catalog steps.

Open problems: tests that only GitHub Actions can run (`ci.yml` has never run):
- PostgreSQL: db-roles, identity `database.test.ts`, `catalog/tests/integration/database.test.ts` (T-DAT-005/006, T-COD-002, T-SEC-003, T-COD-004, T-CAT-023/024). Catalog SQL ran only on PGlite.
- Playwright: `tests/e2e/catalog-pages.spec.ts` (T-WEB-007, 008, 010, 012, 013, 014, 016, 017, 018, 020) and the Part 2 specs.
- Unticked for that reason: K-3.4.3 and four Part 3 done-when items (browse, seller, pictures and seed, identity stopped), as for Parts 1 and 2.

Unfixed review findings. Part 1: Optional `web/src/server/clients/service-call.ts` no body size cap; Nit `web/src/server/config/web.ts:6` throws on invalid WEB_ORIGIN.
Part 3: Optional whole Cookie header sent to catalog; global turbopack alias; no test for the identity pool error listener (D-58).
Part 2: Optional `web/src/server/account-routes.ts:37` uses last X-Forwarded-For entry; `identity/src/routes/app.ts:164` attempt limit after validation (SPEC 5.4 step 5); E_UNAUTHENTICATED message reused for missing session (`identity/src/domain/errors.ts`); no SIGTERM shutdown in identity; web forwards the whole Cookie header. Nit `web/src/server/clients/service-call.ts:6` stacked doc comments.

Coverage (SPEC 11.1): catalog unit+api domain 97.4%, routes 96.8%, services 93.8% (repository only on PG in CI); web 94.0% statements, 86.9% branches (target 70%).
Untested: web `session.ts` (40% lines), catalog `main.ts`, `migrate.ts`, `seed.ts` entry points, PostgreSQL repository.
Audit: npm audit root, identity, catalog, web 0 vulnerabilities. pip-audit contracts: no known vulnerabilities. No package upgraded.
Verified here: tsc, `npm run check`, root unit 85, python tests, identity and catalog unit+api, web 217 tests. Python 11 tests pass (pydantic via pip --target).
