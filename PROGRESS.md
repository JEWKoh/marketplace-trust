# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: Part 4 (orders service, web cart, checkout, history, seller orders), built. Parts 1 to 3 are pull requests #2, #3 and the Part 3 one.
Branch: `part-4-orders`. Pull request: number pending owner (not opened from the sandbox).
Next step: senior review of the Part 4 pull request (batch 5.1), then Part 5 (trust) after re-checking the 4 datasets in DATA.md from a GitHub Actions run.
Decisions: D-59 review of Part 3 (no Critical or Required), D-60 spec self-review of Part 4, D-61 orders choices. `ci.yml` got additive orders steps; `web/next.config.mjs` got a second turbopack alias.

Open problems: tests that only GitHub Actions can run (`ci.yml` has never run):
- PostgreSQL: db-roles, identity, catalog and `orders/tests/integration/database.test.ts`. Catalog and orders SQL ran only on PGlite.
- Playwright: `tests/e2e/orders-pages.spec.ts` (T-WEB-031, 034, 036, 038) and the earlier specs.
- Unticked for that reason: K-3.4.3, K-4.4.2, K-4.4.3, two Part 4 done-when items (buy flow, catalog stopped) and the earlier Part 1 to 3 ones.

Unfixed review findings. Part 3 (D-59, no Critical or Required): Optional `catalog-service.ts:497-505` edit leaves the listing pending on DB failure; `pg-listing-repository.ts:193-195` failed ROLLBACK hides the first error; no response body size cap in `catalog/src/repositories/service-call.ts:261` and `web/src/server/clients/service-call.ts:270`; `catalog/src/routes/app.ts:290-293` asks identity before the token permission check. Nit `web/.../service-call.ts:196-197` doc comments; `web/src/shared/lib/search-params.ts` comma expressions.
Part 4 limitation (D-60): the catalog internal listing has no `archived` field, so archived listings can be ordered (needs a Part 3 contract change).
Parts 1 and 2: Optional web `service-call.ts` size cap, `web.ts:6` throws on invalid WEB_ORIGIN, `account-routes.ts:37` last X-Forwarded-For entry, identity attempt limit after validation, no SIGTERM in identity, whole Cookie header forwarded; global turbopack alias, no test for the identity pool error listener.

Coverage (SPEC 11.1): orders unit+api statements 92.3%, branches 89.0%, routes 96.4%, services 93.3% (PostgreSQL repository only in CI); web 94.0% statements, 85.7% branches (target 70%). Untested: orders and catalog `main.ts`, `migrate.ts`, `seed.ts`, web `session.ts` (40% lines).
Audit: npm audit root, identity, catalog, orders, web 0 vulnerabilities. pip-audit not run (not installed, no network). No package upgraded.
Verified here: tsc, `npm run check`, unit+api tests of root, identity, catalog, orders, web; python tests.
