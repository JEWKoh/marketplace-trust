# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, plus fixes after five e2e runs (D-96 to D-101). K-9.2.2 results are still missing.
Branch: `part-9-e2e-fix-4`. Pull request: opened by the owner session after the push, see GitHub. Only the owner merges.
Fixed in D-100 and D-101 (tests only, production unchanged): the T-A11Y-003 reading order rule now compares vertical ranges; T-WEB-023 makes its own queue item so proof step 6 finds two open items; second browser contexts (steps 8 and 12, T-WEB-023) get the baseURL.
Ran here: `check:docs`, `test:unit`, web unit tests. Not run here: Playwright, a browser, PostgreSQL, the services (GitHub Actions only), so these fixes are untried.
Next step: the owner runs `e2e.yml` and reads the `test-results` and `service-logs` artifacts. Steps 7 to 12 have never run. Then the owner commits the artifacts to `docs/proof/`, and a new session runs K-9.4, the junior review.
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data (Place order, Create listing, Send message, Send review) are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, which is not shown to be trust itself. `train.yml` does not run `training.fraud_pipeline` (owner decision).
Visible in the proof screenshots, not fixed: the Search button text wraps as "Sear / ch" in the header at 1280 px; the moderation queue table headers break mid-word ("Sour ce", "Priorit y").
Unticked on purpose: K-9.2.2, all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Optional, Part 7: audit append-only rests on `REVOKE FROM CURRENT_USER` (`moderation/migrations/001_moderation.sql:44`); no response size cap in `service-call.ts`; `community-service.ts:396-405` review not marked queued; `ModerationQueue.tsx:92-101` rollback with two decisions in flight.
Optional, Part 8: `order-service.ts:214-215` resend loop up to 100 s; `pg-order-repository.ts` unqueuedSql can starve newer orders; `order-service.ts:127-147` inline calls add about 4 s to `place`; `fraud_pipeline.py:28-31` and `fraud_model.py:163` vs `model_file.py:225`.
Earlier Optional: orders failed status change leaves order pending; `ROLLBACK` hides first error in pg repositories; `catalog-service.ts:497-505`; `queue-timer.ts` coverage (D-73); community near-copy setters.
Decisions: D-62 to D-101.
