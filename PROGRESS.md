# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, plus two fixes after the first e2e runs (D-96, D-97). K-9.2.2 results are still missing.
Branch: `part-9-e2e-fix`. Pull request: number to be filled by the owner (new small PR, because PR #20 was already merged). Only the owner merges.
Fix A: identity answered 429 on sign-in and sign-up (5 per 60 s per IP). The specs now sign in each seeded account once in `tests/e2e/auth.setup.ts` and reuse the session, the helpers in `tests/e2e/auth-helpers.ts` wait for Retry-After and retry once, and Playwright uses one worker. Identity is unchanged (D-97).
Fix B to D: T-WEB-006 selects `p.form-error`. T-A11Y-003 expects the category and title links of the home page. Listing title links are 44 px high (`web/src/app/globals.css`, test `web/tests/unit/target-size.test.ts`).
Fix E: T-WEB-017 waits for the become-seller reload before it opens `/sell` (also in `becomeSeller` of `proof-helpers.ts`).
Debugging: `e2e.yml` uploads `tests/e2e/test-results/` as the `test-results` artifact. Playwright keeps a trace and a screenshot on failure.
Ran here: `npm run check:docs`, `npm run test:unit`, web unit tests, all ok. Not run here: `e2e.yml`, Playwright, PostgreSQL, the services (GitHub Actions only).
Next step: the owner runs `e2e.yml` again and reads the `test-results` artifact. Then the owner commits the artifacts to `docs/proof/`, and a new session runs K-9.4, the junior review.
Open problems: T-WEB-016 (seller heading), T-WEB-028 (search link) and T-WEB-029 (empty inbox) have no proven cause and were not changed; they may follow from A. The "Go to search" link of the old placeholder page no longer exists, so T-A11Y-003 no longer lists it. `train.yml` does not run `training.fraud_pipeline` (owner decision).
Unticked on purpose: K-9.2.2 (e2e only runs in GitHub Actions), all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Unfixed Optional findings, Part 7: audit append-only rests on `REVOKE FROM CURRENT_USER` (`moderation/migrations/001_moderation.sql:44`); no response size cap in `service-call.ts` (moderation, community, orders, catalog, web); `community-service.ts:396-405` review not marked queued; `ModerationQueue.tsx:92-101` rollback with two decisions in flight.
Unfixed Optional findings, Part 8: `order-service.ts:214-215` resend loop up to 100 s when moderation is down; `pg-order-repository.ts` unqueuedSql can starve newer orders; `order-service.ts:127-147` inline calls add about 4 s to `place`; `fraud_pipeline.py:28-31` writes `fraud.json` before the parity check and `fraud_model.py:163` can pick a threshold that `model_file.py:225` rejects. Nit: `order-service.ts:147` response can show held after a concurrent decision.
Earlier Optional: orders failed status change leaves order pending; `ROLLBACK` hides first error in orders and catalog pg repositories; catalog `catalog-service.ts:497-505`; catalog `queue-timer.ts` coverage 83/80 (D-73); community near-copy setters. Nits: unused `queueItemView`, unused `"patch"`.
Decisions: D-62 to D-98.
