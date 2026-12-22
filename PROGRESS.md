# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, including the README proof screenshots (K-9.3.3, D-105). K-9.2.2 results are still missing.
Branch: `proof-run-50920758763`. Pull request #29. Only the owner merges.
Ran here: `check:docs`, `test:unit`, web unit tests. Not run here: Playwright, a browser, PostgreSQL and the seven services.
Next step: Part 9 batch 9.4 (junior review, K-9.4.1) with the NEXT PART prompt, after the owner merges.
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, which is not shown to be trust itself. `train.yml` does not run `training.fraud_pipeline` (owner decision).
Noticed, not changed: the checks on this branch did not run for the bot's commit, because a push with the built-in token does not start workflows. Proof step 9 shows the synthetic order as "Status: Confirmed" (the model did not hold it); the README says so.
Skipped: no screenshot or proof-report.json was changed; Playwright was not run.
Unticked on purpose: K-9.2.2, all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Decisions: D-62 to D-105.
Why: correctness first, then the smaller change.
