# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, plus fixes after six e2e runs (D-96 to D-102) and the UI line-break fix K-9.2.6 (D-103). K-9.2.2 results are still missing.
Branch: `part-9-ui-fix`. Pull request: to be opened. Only the owner merges. Pull request #26 is merged into main.
Fixed in D-103 (CSS only, `web/src/app/globals.css`): "Search", the queue table headers, the row header "Review" and the chip "Block" stay on one line. Checked in Chrome at 1280, 1024, 768 and 320 px in a copy with the real stack; not yet confirmed in GitHub Actions.
Ran here: `check:docs`, `test:unit`, web unit tests. A CSS rule cannot be unit tested.
Next step: the owner runs `e2e.yml` and reads the `test-results` and `service-logs` artifacts, then commits the artifacts to `docs/proof/`, and a new session runs K-9.4, the junior review.
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, which is not shown to be trust itself. `train.yml` does not run `training.fraud_pipeline` (owner decision).
Noticed, not changed: proof step 8 reports "Status: Not published" and step 9 "Status: Confirmed"; the README proof section must not describe them as held.
Unticked on purpose: K-9.2.2, all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Optional items from Parts 7 and 8 are listed in DECISIONS.md D-62 to D-102.
Decisions: D-62 to D-103.
