# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, fixes after six e2e runs (D-96 to D-103), and K-9.2.7 (D-104): proof step 8 counts "Not published" as held, step 9 is named synthetic-result, and `e2e.yml` can push the proof files to a branch. K-9.2.2 results are still missing.
Branch: `part-9-proof-commit`. Pull request: not yet opened (the owner or the caller opens it). Only the owner merges.
Ran here: `check:docs`, `check:readme`, `check:workflows`, `test:unit`, web unit tests.
Not run here: the job `commit-proof` (needs GitHub), Playwright, a browser, PostgreSQL and the seven services.
Next step: the owner runs `e2e.yml` once with `commit_proof` set to true, which confirms the job `commit-proof` and pushes a branch `proof-run-<run id>`. The owner reviews and merges that branch. Then a new session runs K-9.4, the junior review.
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, which is not shown to be trust itself. `train.yml` does not run `training.fraud_pipeline` (owner decision). The job `commit-proof` has never run.
Noticed, not changed: proof step 9 shows the synthetic order as "Status: Confirmed" because the weak tree model (D-93, D-94) did not flag it. It is recorded as it is; the README proof section must not describe it as held.
Changed: `scripts/check-workflows.mjs` write exception is now a table of two exact (file, job) pairs (D-70 and D-104). No check was switched off.
Unticked on purpose: K-9.2.2, all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Optional items from Parts 7 and 8 are listed in DECISIONS.md D-62 to D-104.
Decisions: D-62 to D-104.
Why: correctness first, then the smaller change.
