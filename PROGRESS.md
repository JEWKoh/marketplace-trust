# PROGRESS.md

Last completed Part: Part 8 (fraud scoring), batches 8.1 to 8.8, except K-8.5.1 and K-8.5.2 (below).
Branch: `part-8-fraud`, from `main`. Pull request: #19 (open). Only the owner merges.
Next step: review of the Part 8 pull request with /code-review-and-quality, then Part 9 (proof). Owner decision first: should `train.yml` run `training.fraud_pipeline`? It does not, and it was not edited (it needs its own `ci` commit).
Fraud model (D-93, D-94): decision tree as JSON nodes, now trained on 200000 synthetic orders (was 20000; size fixed in advance, nothing else changed). Depth 6, threshold 0.1, chosen on validation. Test split read once: 40000 orders, 1219 fraud. Test cost 60205, hold-nothing 60950, hold-everything 193905, so the tree still beats hold-nothing, by 745 units (1.2 percent). Precision 0.1077, recall 0.0714. The 2 percent label noise still limits any model.
Block 0.9 is never reached (largest leaf 0.3026), so trust only allows or flags. 0.9 was not lowered. Parity: plain `FraudTree` equals scikit-learn on all 40000 test rows, largest difference 0.
Ran here: trust 380 tests (Python 3.12, pinned packages), orders 93, web 379, root 112, `npm run check`, typecheck (root, orders, web), Python contract tests 13. New file rules were mutation-checked.
Coverage (Part 8, ran here, with fakes): orders wiring 98.8 to 100 percent lines (target 90/80); web orders and moderation components 87.5 to 100 percent (target 70). Trust coverage not measured (coverage tool not installed here).
Not covered: orders `main.ts`, `migrate.ts`, PostgreSQL repository; web `use-moderation-actions.ts`. New orders SQL (listUnqueued, markQueued, buyerActivity, fraud_score write) was only checked against the memory fake.
`npm audit`: 0 vulnerabilities in root, web, identity, catalog, community, orders, moderation. `pip-audit` not installed, not run. No upgrades.
Unticked on purpose: K-8.5.1, K-8.5.2 (T-WEB-051, T-WEB-052 are Playwright, CI only), all `User check:` lines, and earlier items K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Open problems: only GitHub Actions can run every `database.test.ts` (PostgreSQL, incl. T-MOD-012) and all Playwright specs; `train.yml` skips the fraud step (owner decision); the fraud tree beats hold-nothing by 745 test units (1.2 percent) and never blocks; unfixed Optional findings and Nits below.
Unfixed Optional findings, Part 7 review: audit append-only rests on `REVOKE FROM CURRENT_USER` (`moderation/migrations/001_moderation.sql:44`); no response size cap in `service-call.ts` of moderation, community, orders, catalog and web; `community-service.ts:396-405` review not marked queued after a decision; `ModerationQueue.tsx:92-101` rollback with two decisions in flight.
Earlier unfixed Optional: orders `order-service.ts:114-124,161-165` failed status change leaves order pending; `ROLLBACK` hides the first error in pg repositories of orders and catalog; catalog `catalog-service.ts:497-505`; catalog `queue-timer.ts` coverage 83/80 (D-73); community `setMessageStatus` and `setReviewStatus` near copies.
Nits: `queueItemView` unused in `moderation/src/domain/schemas.ts:54-69`; unused `"patch"` in `moderation/src/routes/app.ts:221`.
Noticed, not changed: two moderators deciding one item at once (D-84); no header link to `/moderation` (D-86); owners send no `checks`, so items show "No scores" (D-86).
Not run here: Playwright, PostgreSQL integration tests, `pip-audit`, trust coverage, `train.yml` and `ci.yml` on these commits.
Decisions: D-62 to D-94.
