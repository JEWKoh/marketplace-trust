# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, plus K-9.3.7 (the fraud model is trained in `train.yml`, D-106). K-9.2.2 results are still missing.
Branch: `part-9-train-fraud`. Pull request: see the link in the report (opened by the agent, only the owner merges).
Ran here: `check:docs`, `test:unit`, `python -m pytest trust/tests`, web unit tests. Not run here: the changed workflow, Playwright, a browser, PostgreSQL and the seven services.
Next step: owner merges, runs train once (flows: record_checksums false) and compares fraud.json from the run with `trust/models/fraud.json`, then Part 9 batch 9.4 (junior review, K-9.4.1).
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, which is not shown to be trust itself. The fraud step of `train.yml` has never run, so the identity of fraud.json is not confirmed.
Noticed, not changed: DECISIONS.md says the branch `models-50689413188` was kept, but it is gone (only `main` exists); the comment of train.yml now says so. Step 9 of the proof shows "Status: Confirmed"; the README says so.
Skipped: the changed workflow could not be run here. No screenshot or proof-report.json was changed.
Unticked on purpose: K-9.2.2, all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Decisions: D-62 to D-106.
Why: correctness first, then the smaller change.
