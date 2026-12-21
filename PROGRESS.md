# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, plus fixes after six e2e runs (D-96 to D-102). K-9.2.2 results are still missing.
Branch: `part-9-e2e-fix-5`. Pull request pending (number to be filled in). Only the owner merges.
Fixed in D-102 (tests only, production unchanged): T-A11Y-003 measures focus boxes in page coordinates; proof step 6 and step 8 wait for the streamed content; step 10 uses exact text.
Ran here: `check:docs`, `test:unit`, web unit tests. The owner ran the three edits once in a copy with PostgreSQL 18.4, the seven services and Chrome (flows 38, proof 17 passed); not yet confirmed in GitHub Actions.
Next step: the owner runs `e2e.yml` and reads the `test-results` and `service-logs` artifacts. Steps 7 to 12 have never run. Then the owner commits the artifacts to `docs/proof/`, and a new session runs K-9.4, the junior review.
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data (Place order, Create listing, Send message, Send review) are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, which is not shown to be trust itself. `train.yml` does not run `training.fraud_pipeline` (owner decision).
Visible in the proof screenshots, not fixed: proof step 8 reports "Status: Not published" and step 9 "Status: Confirmed" (the README proof section must not describe them as held); the Search button text wraps as "Sear / ch" in the header at 1280 px; the moderation queue table headers break mid-word ("Sour ce", "Priorit y").
Unticked on purpose: K-9.2.2, all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Optional, Part 7: audit append-only rests on `REVOKE FROM CURRENT_USER` (`moderation/migrations/001_moderation.sql:44`); no response size cap in `service-call.ts`; `community-service.ts:396-405` review not marked queued; `ModerationQueue.tsx:92-101` rollback with two decisions in flight.
Optional, Part 8: `order-service.ts:214-215` resend loop up to 100 s; `pg-order-repository.ts` unqueuedSql can starve newer orders; `order-service.ts:127-147` inline calls add about 4 s to `place`; `fraud_pipeline.py:28-31` and `fraud_model.py:163` vs `model_file.py:225`.
Earlier Optional: orders failed status change leaves order pending; `ROLLBACK` hides first error in pg repositories; `catalog-service.ts:497-505`; `queue-timer.ts` coverage (D-73); community near-copy setters.
Decisions: D-62 to D-102.
