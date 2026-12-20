# Part 5: Trust with text models and training workflow: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 5: Trust with text models and training workflow.

Needs: Parts 1 to 3 (training workflow and CI from Part 1, catalog to wire in Part 3)

When a service it calls is down: If trust is down, slower than 2000 ms or returns an invalid body, catalog keeps the new or edited listing held with reason trust_unavailable (D-09) and never shows it to others. Moderation does not exist yet: queue calls go to a fake in tests, and in the running system the item stays held and is resent every 60 seconds. Orders keep the temporary scorer.

### F-CAT-09: Catalog decision handling and fail-safe   (Part 5)

- R1. WHEN trust returns allow THE system SHALL set the listing to published.
- R2. WHEN trust returns flag THE system SHALL set held and send a queue item to moderation, and WHEN it returns block THE system SHALL set blocked and send a queue item.
- R3. IF trust is down, slower than 2000 ms or returns an invalid response THEN THE system SHALL leave the listing held, never published.
- R4. IF moderation is down WHEN a queue item is due THEN THE system SHALL keep the listing held and retry every 60 seconds.
- R5. WHILE a listing is pending, held or blocked THE system SHALL NOT return it to any user except its owner and moderation.

Out of scope: nothing beyond what the lines above state.

### F-TRU-10: Training pipeline and metrics.json   (Part 5)

- R1. WHEN the training workflow runs THE system SHALL download each dataset, check its file checksum, train with fixed seed 42, export JSON models and write metrics.json.
- R2. THE metrics.json file SHALL hold per model precision, recall, F1 on the held-out test set, the same numbers for a trivial baseline, the data sizes and the dataset file names.
- R3. IF a model does not beat its baseline on F1 THEN THE system SHALL publish the result unchanged and mark it negative.

Out of scope: nothing beyond what the lines above state.

### NF-CI-03: Training workflow artifacts   (Part 5)

- R1. THE training workflow SHALL upload metrics.json and the JSON models as artifacts and SHALL NOT commit anything.

Out of scope: nothing beyond what the lines above state.

### NF-ML-01: Metrics and baselines   (Part 5)

- R1. EVERY model SHALL be reported with precision, recall and F1 on a held-out test set against a trivial baseline, and every number in the README SHALL come from metrics.json.

Out of scope: nothing beyond what the lines above state.

### F-TRU-01: Injection check   (Part 5)

- R1. WHEN text is scored THE system SHALL return an injection score from 0 to 1 from a TF-IDF logistic regression model and plain rules.
- R2. WHEN a rule matches THE system SHALL raise the score to at least 0.6 and name the rule in the reason.
- R3. WHEN the score is 0.5 or more and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.

Out of scope: Any claim of protecting a live assistant: none is connected.

### F-TRU-02: Toxicity check   (Part 5)

- R1. WHEN text is scored THE system SHALL return a toxicity score from 0 to 1 from a TF-IDF logistic regression model.
- R2. WHEN the score is 0.5 or more and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.

Out of scope: nothing beyond what the lines above state.

### F-TRU-03: Spam check   (Part 5)

- R1. WHEN text is scored THE system SHALL return a spam score from 0 to 1 from a TF-IDF logistic regression model.
- R2. WHEN the score is 0.5 or more and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.

Out of scope: nothing beyond what the lines above state.

### F-TRU-04: Review sentiment   (Part 5)

- R1. WHEN text with context review is scored THE system SHALL return a positive probability from a binary model and a label.
- R2. WHEN the probability is from 0.4 to 0.6 inclusive THE system SHALL label it mixed, above 0.6 positive and below 0.4 negative.
- R3. THE system SHALL NOT change the decision because of the sentiment label alone.

Out of scope: nothing beyond what the lines above state.

### F-TRU-05: Rating and text disagreement   (Part 5)

- R1. WHEN stars are 4 or 5 and the positive probability is 0.2 or less, or stars are 1 or 2 and the probability is 0.8 or more, THE system SHALL return disagreement true and queue priority low.
- R2. WHEN stars are 3 or missing THE system SHALL return disagreement false.
- R3. THE system SHALL keep the decision allow when only disagreement fired.

Out of scope: nothing beyond what the lines above state.

### F-TRU-06: Text decision and reason   (Part 5)

- R1. WHEN text is scored THE system SHALL return each check with name, score, decision and reason code, and an overall decision equal to the worst check (allow, then flag, then block).
- R2. IF the text is longer than 2000 characters or the context is not listing, message or review THEN THE system SHALL return E_VALIDATION.
- R3. THE system SHALL return reason none when every check allows.

Out of scope: nothing beyond what the lines above state.

### F-TRU-08: JSON models and plain evaluation   (Part 5)

- R1. WHEN the service starts THE system SHALL load each model from a JSON file, validate it against a schema and refuse to start if a file is missing, over 5 MB or invalid.
- R2. THE system SHALL NOT import pickle, joblib or any loader that runs code, and SHALL NOT load any non-JSON model file.
- R3. THE plain evaluation SHALL match scikit-learn probabilities within 0.000001 on every row of each test split.

Out of scope: nothing beyond what the lines above state.

### F-TRU-09: Models endpoint   (Part 5)

- R1. WHEN an allowed service asks for models THE system SHALL return each model name, format version and SHA-256 of its file, and nothing about training text.

Out of scope: nothing beyond what the lines above state.

### NF-COD-04: Open for new checks   (Part 5)

- R1. A NEW text check SHALL be added as a new handler in the trust registry without editing the scoring runner.

Out of scope: nothing beyond what the lines above state.

### NF-DAT-04: Trust has no database   (Part 5)

- R1. THE trust service SHALL have no database connection, no database driver and no writes to disk.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-10: Models never execute text   (Part 5)

- R1. THE trust service SHALL treat submitted text only as data: no eval, exec, subprocess, template rendering or file path from text.

Out of scope: nothing beyond what the lines above state.

### F-TRU-11: Injection red-team list and report   (Part 5)

- R1. THE repository SHALL hold a self-written red-team list of at least 60 injection and bypass attempts in 6 named categories.
- R2. WHEN the red-team run executes THE system SHALL write a report with the detection rate per category and every missed case.

Out of scope: nothing beyond what the lines above state.

### F-WEB-11: Status words for held and blocked items   (Part 5)

- R1. WHEN an owner sees a listing, message, review or order that is held or blocked THE system SHALL show the words Under review or Not published with a short reason, and colour SHALL NOT be the only signal.
- R2. WHILE an owned item is pending THE system SHALL refetch its status every 5 seconds and stop when the status changes.

Out of scope: nothing beyond what the lines above state.

### NF-ST-02: No copies of server data   (Part 5)

- R1. THE web service SHALL NOT copy server data into Zustand or useState, except form drafts.

Out of scope: nothing beyond what the lines above state.
