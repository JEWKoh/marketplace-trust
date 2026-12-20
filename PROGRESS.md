# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).

Last completed Part: Part 4 (orders, web cart and checkout), built and reviewed (D-62, APPROVED). Part 5 (trust) is NOT built: HARD STOP (SPEC.md 14 rule 3).
Branch: `part-5-trust`. Pull request: number pending owner (not opened from the sandbox).
HARD STOP: START step 4 needs the licence, rows and source URL of the 4 datasets in DATA.md re-checked from GitHub Actions. The sandbox gets HTTP 403 and cannot run Actions, so there is no result. No training code, no trust service, no batches 5.2 to 5.7 exist. K-5.2.1 is unticked.
Next step: run `.github/workflows/datasets-check.yml` by hand (workflow_dispatch) and read its table first. It has never run (D-63), so a first failure may be a wrong API field guess in `scripts/check-datasets.mjs`. If a licence differs, decide DATA.md and D-16 again. Then build batch 5.2.

Open problems: tests that only GitHub Actions can run (`ci.yml` has never run):
- PostgreSQL: db-roles, identity, catalog, orders `tests/integration/database.test.ts` (catalog and orders SQL ran only on PGlite). Playwright: all `tests/e2e` specs.
- Unticked for that reason: K-3.4.3, K-4.4.2, K-4.4.3, two Part 4 done-when items and earlier Part 1 to 3 ones.
- `npm run test:python` fails here: pydantic is not installed and cannot be installed (read-only file system).

Unfixed review findings. Part 4 (D-62, no Critical or Required), Optional: `orders/src/services/order-service.ts:114-124,161-165` failed status change leaves order pending; `orders/src/repositories/service-call.ts:57` no body cap; `pg-order-repository.ts:109,173` ROLLBACK hides first error; `web/src/server/order-routes.ts:50-66` cart price proxy has no own limit (check); `CartView.tsx:93` checkout shows no total. Limitation (D-60): catalog internal listing has no `archived` field, so archived listings can be ordered.
Part 3 (D-59), Optional: `catalog-service.ts:497-505` edit leaves listing pending on DB failure; `pg-listing-repository.ts:193-195` ROLLBACK hides first error; no body size cap in `catalog/src/repositories/service-call.ts:261` and `web/src/server/clients/service-call.ts:270`; `catalog/src/routes/app.ts:290-293` asks identity before token check. Nit `web/.../service-call.ts:196-197`, `search-params.ts` comma expressions.
Parts 1 and 2 Optional: web size cap, `web.ts:6` throws on invalid WEB_ORIGIN, `account-routes.ts:37` last X-Forwarded-For entry, identity attempt limit after validation, no SIGTERM in identity, whole Cookie header forwarded, global turbopack alias, no test for the identity pool error listener.

Decisions: D-62 review of Part 4, D-63 dataset re-check workflow and hard stop.
Verified here: tsc, `npm run check`, `npm run test:unit` (94 tests). Not run: workflow, python tests (no pydantic).
