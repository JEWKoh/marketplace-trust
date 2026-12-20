# Trust: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

### F-TRU-10: Training pipeline and metrics.json   (Part 3)

- R1. WHEN the training workflow runs THE system SHALL download each dataset, check its file checksum, train with fixed seed 42, export JSON models and write metrics.json.
- R2. THE metrics.json file SHALL hold per model precision, recall, F1 on the held-out test set, the same numbers for a trivial baseline, the data sizes and the dataset file names.
- R3. IF a model does not beat its baseline on F1 THEN THE system SHALL publish the result unchanged and mark it negative.

Out of scope: nothing beyond what the lines above state.

### NF-CI-03: Training workflow artifacts   (Part 3)

- R1. THE training workflow SHALL upload metrics.json and the JSON models as artifacts and SHALL NOT commit anything.

Out of scope: nothing beyond what the lines above state.

### NF-ML-01: Metrics and baselines   (Part 3)

- R1. EVERY model SHALL be reported with precision, recall and F1 on a held-out test set against a trivial baseline, and every number in the README SHALL come from metrics.json.

Out of scope: nothing beyond what the lines above state.

### F-TRU-01: Injection check   (Part 3)

- R1. WHEN text is scored THE system SHALL return an injection score from 0 to 1 from a TF-IDF logistic regression model and plain rules.
- R2. WHEN a rule matches THE system SHALL raise the score to at least 0.6 and name the rule in the reason.
- R3. WHEN the score is 0.5 or more and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.

Out of scope: Any claim of protecting a live assistant: none is connected.

### F-TRU-02: Toxicity check   (Part 3)

- R1. WHEN text is scored THE system SHALL return a toxicity score from 0 to 1 from a TF-IDF logistic regression model.
- R2. WHEN the score is 0.5 or more and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.

Out of scope: nothing beyond what the lines above state.

### F-TRU-03: Spam check   (Part 3)

- R1. WHEN text is scored THE system SHALL return a spam score from 0 to 1 from a TF-IDF logistic regression model.
- R2. WHEN the score is 0.5 or more and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.

Out of scope: nothing beyond what the lines above state.

### F-TRU-04: Review sentiment   (Part 3)

- R1. WHEN text with context review is scored THE system SHALL return a positive probability from a binary model and a label.
- R2. WHEN the probability is from 0.4 to 0.6 inclusive THE system SHALL label it mixed, above 0.6 positive and below 0.4 negative.
- R3. THE system SHALL NOT change the decision because of the sentiment label alone.

Out of scope: nothing beyond what the lines above state.

### F-TRU-05: Rating and text disagreement   (Part 3)

- R1. WHEN stars are 4 or 5 and the positive probability is 0.2 or less, or stars are 1 or 2 and the probability is 0.8 or more, THE system SHALL return disagreement true and queue priority low.
- R2. WHEN stars are 3 or missing THE system SHALL return disagreement false.
- R3. THE system SHALL keep the decision allow when only disagreement fired.

Out of scope: nothing beyond what the lines above state.

### F-TRU-06: Text decision and reason   (Part 3)

- R1. WHEN text is scored THE system SHALL return each check with name, score, decision and reason code, and an overall decision equal to the worst check (allow, then flag, then block).
- R2. IF the text is longer than 2000 characters or the context is not listing, message or review THEN THE system SHALL return E_VALIDATION.
- R3. THE system SHALL return reason none when every check allows.

Out of scope: nothing beyond what the lines above state.

### F-TRU-08: JSON models and plain evaluation   (Part 3)

- R1. WHEN the service starts THE system SHALL load each model from a JSON file, validate it against a schema and refuse to start if a file is missing, over 5 MB or invalid.
- R2. THE system SHALL NOT import pickle, joblib or any loader that runs code, and SHALL NOT load any non-JSON model file.
- R3. THE plain evaluation SHALL match scikit-learn probabilities within 0.000001 on every row of each test split.

Out of scope: nothing beyond what the lines above state.

### F-TRU-09: Models endpoint   (Part 3)

- R1. WHEN an allowed service asks for models THE system SHALL return each model name, format version and SHA-256 of its file, and nothing about training text.

Out of scope: nothing beyond what the lines above state.

### NF-COD-04: Open for new checks   (Part 3)

- R1. A NEW text check SHALL be added as a new handler in the trust registry without editing the scoring runner.

Out of scope: nothing beyond what the lines above state.

### NF-DAT-04: Trust has no database   (Part 3)

- R1. THE trust service SHALL have no database connection, no database driver and no writes to disk.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-10: Models never execute text   (Part 3)

- R1. THE trust service SHALL treat submitted text only as data: no eval, exec, subprocess, template rendering or file path from text.

Out of scope: nothing beyond what the lines above state.

### F-TRU-11: Injection red-team list and report   (Part 3)

- R1. THE repository SHALL hold a self-written red-team list of at least 60 injection and bypass attempts in 6 named categories.
- R2. WHEN the red-team run executes THE system SHALL write a report with the detection rate per category and every missed case.

Out of scope: nothing beyond what the lines above state.

### F-TRU-12: Synthetic order generator   (Part 6)

- R1. WHEN the generator runs with seed 42 THE system SHALL create 20000 orders with a documented fraud rate of 3 percent and documented rules plus 2 percent label noise.
- R2. THE same seed SHALL give byte-identical output.
- R3. THE documentation SHALL state that results show how well a model recovers the generator's rules and say nothing about real fraud.

Out of scope: nothing beyond what the lines above state.

### F-TRU-13: Fraud model and cost-based threshold   (Part 6)

- R1. WHEN the fraud model is trained THE system SHALL split stratified 60, 20, 20 into train, validation and test, and keep the true class balance without resampling.
- R2. THE system SHALL compute total cost for thresholds from 0.05 to 0.95 in steps of 0.05, using 50 units for a missed fraud and 5 units for a wrongly held order, and write the table to metrics.json.
- R3. THE system SHALL pick the threshold with the lowest validation cost and report the test cost at that threshold next to the cost of holding nothing and of holding everything.

Out of scope: nothing beyond what the lines above state.

### F-TRU-07: Fraud score for an order   (Part 6)

- R1. WHEN an order summary is posted THE system SHALL return a fraud probability and a decision using the threshold stored with the model.
- R2. WHEN the probability is at or above the stored flag threshold and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.
- R3. IF a feature is missing, not a number or out of range THEN THE system SHALL return E_VALIDATION.

Out of scope: nothing beyond what the lines above state.
