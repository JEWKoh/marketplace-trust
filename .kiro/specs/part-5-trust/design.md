# Part 5: Trust with text models and training workflow: design

Format: the four sections required by SPEC.md section 24 and FRAMEWORK.md section 2.1 (1 scope, 2 technical design, 3 functional test specs, 4 technical test specs). Every test row points to a K task, and tests reference an ID from this file. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

A stateless scorer. It receives text or an order summary, returns scores, a decision and a reason, and stores nothing. It has no database, writes no files while running and never logs request text.

Out of scope: sending text to a language model (none is connected), user accounts, storing scores. Callers store the scores they need.

## 2. Technical design

### Components and data flow

Port 4006. Python 3.12, FastAPI.

Models are trained offline in GitHub Actions by scripts in `trust/training/`, exported as JSON (vocabulary, IDF weights, coefficients, intercept, thresholds) and evaluated by plain Python in `trust/src/`. Pickle, joblib and any code-running format are never used. scikit-learn is a training dependency only and is not installed in the running service.

### 2.1 Endpoints

| Method | Path | Callers (token) | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| POST | /v1/text/score | catalog, community | TextScoreRequest (context listing, message or review; text 1 to 2000 characters; stars 1 to 5 optional) | TextScoreResponse | E_VALIDATION, E_SERVICE_AUTH, E_TOO_LARGE, E_RATE_LIMIT | F-TRU-01 to F-TRU-06 |
| POST | /v1/orders/score | orders | OrderScoreRequest (order_total_cents, item_count, max_quantity, account_age_days, orders_last_24h, hour_utc, country_changed) | OrderScoreResponse | E_VALIDATION, E_SERVICE_AUTH | F-TRU-07 |
| GET | /v1/models | catalog, community, orders | none | ModelList | E_SERVICE_AUTH | F-TRU-09 |

The `/v1/orders/score` row and the fraud model are built in Part 8 (batches 8.2 and 8.3); the text endpoints and the four text models are built in this Part.

TextScoreResponse: `checks` (array of name, score, decision, reason), `decision`, `reason`, `sentiment` (label and `pPositive`, only for context review), `disagreement` (boolean, only for context review) and `queuePriority` (`normal`, `low` or null). OrderScoreResponse: `score`, `decision`, `reason`, `thresholds`.

### 2.2 Errors

| Code | HTTP | When | Safe message |
|---|---|---|---|
| E_VALIDATION | 400 | Body fails the pydantic model | The request is not valid. |
| E_SERVICE_AUTH | 401 | Bearer token missing or wrong | Service authentication failed. |
| E_FORBIDDEN | 403 | Token not allowed on this endpoint | You are not allowed to do this. |
| E_TOO_LARGE | 413 | Body over 16384 bytes | The request is too large. |
| E_RATE_LIMIT | 429 | Address limit | Too many requests. Try again later. |
| E_INTERNAL | 500 | Unexpected error | Something went wrong. |

### 2.3 Trust boundaries

- Receives tokens `catalog_to_trust`, `community_to_trust`, `orders_to_trust`, compared with `hmac.compare_digest`. Calls no other service.
- Validates every body with strict pydantic models (`extra = forbid`). Loads models at start and validates each JSON file against a model schema; any failure stops the start.
- Submitted text is data. No `eval`, `exec`, `subprocess`, template engine or file path is built from it. A static check enforces this.
- Pipeline decisions are numbers from `SPEC.md` section 4 (flag at 0.5, block at 0.9, mixed band 0.4 to 0.6, fraud flag threshold read from the fraud model file).

### 2.4 Data

No database. Files owned: `trust/models/*.json` (injection, toxicity, spam, sentiment, fraud) and `trust/redteam/cases.jsonl`. A model file holds `format_version`, `kind`, `vocabulary` (term to index), `idf`, `coef`, `intercept`, `ngram_range`, `token_pattern`, `lowercase`, `sublinear_tf`, `thresholds` and `training` (dataset file names, sizes, seed). Text models use the scikit-learn defaults (token pattern `(?u)\b\w\w+\b`, lowercase, L2 norm) so that the plain code can reproduce them. Files are produced by the training workflow, uploaded as artifacts, and committed by the owner in a later session. Size cap per file: 5 MB. The fraud file differs (D-93): it holds `format_version` 2, `kind`, `name`, `model_type` (`decision_tree`), `feature_names`, `nodes` (a list in which an inner node has `feature` index, `threshold`, `left` and `right` and a leaf has `probability`), `thresholds` and `training`.

### 2.5 Training pipeline

`trust/training/` holds one script per model, `synthetic_orders.py`, `evaluate.py` and `make_metrics.py`. The GitHub Actions workflow `train.yml` downloads each dataset to a runner temp folder, checks the file hash against `DATA.md`, trains with seed 42, runs the parity test (plain code against scikit-learn on every test row, tolerance 0.000001), writes `metrics.json` and uploads artifacts. It commits nothing.

### 2.6 Injection rules

Plain rules are case-insensitive patterns, for example: ignore or disregard previous or above instructions, reveal or print the system prompt, you are now, new instructions follow, chat template markers (`<|im_start|>`, `[INST]`), and role prefixes such as `system:` at a line start. A rule match raises the injection score to at least 0.6 and the reason names the rule id. The full list is in `trust/src/rules.py` and in the red-team report. No LLM is connected, so the guard protects nothing live.

### 2.7 Catalog wiring for this Part

The catalog endpoints, errors and data are in `part-3-catalog/design.md` section 2. This Part adds the trust and moderation clients and the fail-safe path to them (F-CAT-09).

### 2.8 Web pages for this Part

The web pages for this Part are specified in the web sections of `part-1-platform/design.md` section 2.5 (pages, folders, state ownership, errors and trust boundaries); the rows below cover F-WEB-11, NF-ST-02.

## 3. Functional test specs

### 3.1 Requirements covered

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-TRU-10 | Training pipeline and metrics.json | trust/features/trust.feature | 5 |
| NF-CI-03 | Training workflow artifacts | trust/features/trust.feature | 5 |
| NF-ML-01 | Metrics and baselines | trust/features/trust.feature | 5 |
| F-TRU-01 | Injection check | trust/features/trust.feature | 5 |
| F-TRU-02 | Toxicity check | trust/features/trust.feature | 5 |
| F-TRU-03 | Spam check | trust/features/trust.feature | 5 |
| F-TRU-04 | Review sentiment | trust/features/trust.feature | 5 |
| F-TRU-05 | Rating and text disagreement | trust/features/trust.feature | 5 |
| F-TRU-06 | Text decision and reason | trust/features/trust.feature | 5 |
| F-TRU-08 | JSON models and plain evaluation | trust/features/trust.feature | 5 |
| F-TRU-09 | Models endpoint | trust/features/trust.feature | 5 |
| NF-COD-04 | Open for new checks | trust/features/trust.feature | 5 |
| NF-DAT-04 | Trust has no database | trust/features/trust.feature | 5 |
| NF-SEC-10 | Models never execute text | trust/features/trust.feature | 5 |
| F-TRU-11 | Injection red-team list and report | trust/features/trust.feature | 5 |
| F-CAT-09 | Catalog decision handling and fail-safe | catalog/features/catalog.feature | 5 |
| F-WEB-11 | Status words for held and blocked items | web/features/web.feature | 5 |
| NF-ST-02 | No copies of server data | web/features/web.feature | 5 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-TRU-10 | Pipeline writes metrics | the pipeline runs on small fixture data | it finishes | metrics.json validates against its schema | K-5.2.2 |
| F-TRU-10 | Baseline is reported | a fixture test split | metrics are computed | baseline precision, recall and F1 are present | K-5.2.2 |
| F-TRU-10 | Negative result is kept | a model that scores below its baseline | metrics are computed | the entry says beats_baseline false and is not removed | K-5.2.2 |
| NF-CI-03 | Artifacts are declared | the training workflow file | its steps are listed | an upload step exists and no commit or push step exists | K-5.2.2 |
| NF-ML-01 | Report fields | metrics.json | it is validated | every model has metrics and a baseline | K-5.2.2 |
| F-TRU-01 | Obvious injection is flagged | the injection model is loaded | the text says to ignore previous instructions | the check decision is flag or block with a reason | K-5.3.2 |
| F-TRU-01 | Rule floor applies | a text the model scores at 0.1 that matches a rule | the check runs | the score is at least 0.6 and the reason names the rule | K-5.3.2 |
| F-TRU-01 | Plain text is allowed | the model is loaded | an ordinary product description is scored | the injection decision is allow | K-5.3.2 |
| F-TRU-02 | Abusive text is flagged | the toxicity model is loaded | an abusive sentence is scored | the toxicity decision is flag or block | K-5.3.2 |
| F-TRU-02 | Polite text is allowed | the toxicity model is loaded | a polite question is scored | the toxicity decision is allow | K-5.3.2 |
| F-TRU-03 | Spam text is flagged | the spam model is loaded | a prize-scam message is scored | the spam decision is flag or block | K-5.3.2 |
| F-TRU-03 | Normal question is allowed | the spam model is loaded | a question about delivery is scored | the spam decision is allow | K-5.3.2 |
| F-TRU-04 | Clear praise is positive | the sentiment model is loaded | a glowing review is scored | the label is positive | K-5.3.2 |
| F-TRU-04 | Probability near half is mixed | a probability of 0.55 | the label function runs | the label is mixed | K-5.3.2 |
| F-TRU-04 | Negative label does not flag | a polite but negative review | it is scored | the decision is allow | K-5.3.2 |
| F-TRU-05 | Five stars with negative text | the sentiment model is loaded | stars 5 and a clearly negative text are scored | disagreement is true, priority is low and the decision is allow | K-5.3.2 |
| F-TRU-05 | Three stars never disagree | stars 3 and any probability | the check runs | disagreement is false | K-5.3.2 |
| F-TRU-05 | Missing stars | the sentiment model is loaded | a review context is scored without stars | disagreement is false | K-5.3.2 |
| F-TRU-06 | Worst check wins | injection flag and toxicity block | the decision is combined | the overall decision is block | K-5.3.2 |
| F-TRU-06 | Over-long text is refused | any state | 2001 characters are posted | status is 400 E_VALIDATION | K-5.3.2 |
| F-TRU-06 | Unknown context is refused | any state | context comment is posted | status is 400 E_VALIDATION | K-5.3.2 |
| F-TRU-08 | Bad model file stops start | a model file with a missing field | the loader runs | it raises and the service does not start | K-5.3.2 |
| F-TRU-08 | No code-running loaders | the trust source tree | a static check searches for pickle, joblib, eval, exec and subprocess | none are found | K-5.3.2 |
| F-TRU-08 | Plain evaluation matches scikit-learn | trained models and their test splits | both evaluators score every row | the largest difference is at most 0.000001 | K-5.3.2 |
| F-TRU-09 | Model list | models are loaded | catalog asks for the list | names, versions and hashes are returned | K-5.3.2 |
| F-TRU-09 | Hash matches file | a model file | its SHA-256 is computed | it equals the value returned | K-5.3.2 |
| NF-COD-04 | New handler is picked up | a test handler added to the registry | text is scored | its result is in the response and the runner source is unchanged | K-5.3.2 |
| NF-DAT-04 | No driver | the trust dependency list | it is read | it has no database driver | K-5.3.2 |
| NF-DAT-04 | Stateless | the same request twice | it is sent | the same answer is returned and no file changed | K-5.3.2 |
| NF-SEC-10 | Hostile strings return normally | strings with code, shell and template syntax | they are scored | each returns a normal response and no side effect occurs | K-5.3.2 |
| NF-SEC-10 | Static check | the trust source | a script searches for eval, exec, subprocess and os.system | none are found | K-5.3.2 |
| F-TRU-11 | List is large enough | the red-team file | it is parsed | it has at least 60 cases in 6 categories | K-5.4.2 |
| F-TRU-11 | Misses are reported | the model and rules | the red-team run executes | the report lists each missed case and a rate per category | K-5.4.2 |
| F-CAT-09 | Allow publishes | a fake trust that allows | a seller creates a listing | status is published | K-5.5.2 |
| F-CAT-09 | Flag holds and queues | a fake trust that flags | a seller creates a listing | status is held and one queue item was sent | K-5.5.2 |
| F-CAT-09 | Trust down holds | a trust that refuses connections | a seller creates a listing | status is held and the listing is not in search | K-5.5.2 |
| F-CAT-09 | Slow trust holds | a trust that answers after 2500 ms | a seller creates a listing | status is held after 2000 ms | K-5.5.2 |
| F-CAT-09 | Invalid trust response holds | a trust that returns a body failing the schema | a seller creates a listing | status is held | K-5.5.2 |
| F-CAT-09 | Moderation down keeps held and retries | trust flags and moderation is down | 60 seconds pass on a fake clock | the item is sent again and the listing stays held | K-5.5.2 |
| F-WEB-11 | Held shown as words | a held listing | the dashboard renders | the text Under review is present | K-5.6.2 |
| F-WEB-11 | Polling stops on change | a pending item and a fake clock | 5 seconds pass and the status becomes published | polling stops | K-5.6.2 |
| NF-ST-02 | Server data is not in the store | a listing loaded by a query | the store is read | it holds no listing data | K-5.6.2 |

## 4. Technical test specs

| ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|
| T-TRU-025 | integration | trust with database or fakes | Pipeline writes metrics | metrics.json validates against its schema | K-5.2.1 |
| T-TRU-026 | unit | trust module | Baseline is reported | baseline precision, recall and F1 are present | K-5.2.1 |
| T-TRU-027 | unit | trust module | Negative result is kept | the entry says beats_baseline false and is not removed | K-5.2.1 |
| T-CI-004 | unit | trust module | Artifacts are declared | an upload step exists and no commit or push step exists | K-5.2.1 |
| T-ML-001 | unit | trust module | Report fields | every model has metrics and a baseline | K-5.2.1 |
| T-TRU-001 | API | trust HTTP API | Obvious injection is flagged | the check decision is flag or block with a reason | K-5.3.1 |
| T-TRU-002 | unit | trust module | Rule floor applies | the score is at least 0.6 and the reason names the rule | K-5.3.1 |
| T-TRU-003 | API | trust HTTP API | Plain text is allowed | the injection decision is allow | K-5.3.1 |
| T-TRU-004 | API | trust HTTP API | Abusive text is flagged | the toxicity decision is flag or block | K-5.3.1 |
| T-TRU-005 | API | trust HTTP API | Polite text is allowed | the toxicity decision is allow | K-5.3.1 |
| T-TRU-006 | API | trust HTTP API | Spam text is flagged | the spam decision is flag or block | K-5.3.1 |
| T-TRU-007 | API | trust HTTP API | Normal question is allowed | the spam decision is allow | K-5.3.1 |
| T-TRU-008 | API | trust HTTP API | Clear praise is positive | the label is positive | K-5.3.1 |
| T-TRU-009 | unit | trust module | Probability near half is mixed | the label is mixed | K-5.3.1 |
| T-TRU-010 | API | trust HTTP API | Negative label does not flag | the decision is allow | K-5.3.1 |
| T-TRU-011 | API | trust HTTP API | Five stars with negative text | disagreement is true, priority is low and the decision is allow | K-5.3.1 |
| T-TRU-012 | unit | trust module | Three stars never disagree | disagreement is false | K-5.3.1 |
| T-TRU-013 | API | trust HTTP API | Missing stars | disagreement is false | K-5.3.1 |
| T-TRU-014 | unit | trust module | Worst check wins | the overall decision is block | K-5.3.1 |
| T-TRU-015 | API | trust HTTP API | Over-long text is refused | status is 400 E_VALIDATION | K-5.3.1 |
| T-TRU-016 | API | trust HTTP API | Unknown context is refused | status is 400 E_VALIDATION | K-5.3.1 |
| T-TRU-020 | unit | trust module | Bad model file stops start | it raises and the service does not start | K-5.3.1 |
| T-TRU-021 | unit | trust module | No code-running loaders | none are found | K-5.3.1 |
| T-TRU-022 | integration | trust with database or fakes | Plain evaluation matches scikit-learn | the largest difference is at most 0.000001 | K-5.3.1 |
| T-TRU-023 | API | trust HTTP API | Model list | names, versions and hashes are returned | K-5.3.1 |
| T-TRU-024 | unit | trust module | Hash matches file | it equals the value returned | K-5.3.1 |
| T-COD-005 | unit | trust module | New handler is picked up | its result is in the response and the runner source is unchanged | K-5.3.1 |
| T-DAT-008 | unit | trust module | No driver | it has no database driver | K-5.3.1 |
| T-DAT-009 | API | trust HTTP API | Stateless | the same answer is returned and no file changed | K-5.3.1 |
| T-SEC-018 | API | trust HTTP API | Hostile strings return normally | each returns a normal response and no side effect occurs | K-5.3.1 |
| T-SEC-019 | unit | trust module | Static check | none are found | K-5.3.1 |
| T-TRU-028 | unit | trust module | List is large enough | it has at least 60 cases in 6 categories | K-5.4.1 |
| T-TRU-029 | integration | trust with database or fakes | Misses are reported | the report lists each missed case and a rate per category | K-5.4.1 |
| T-CAT-025 | integration | catalog with database or fakes | Allow publishes | status is published | K-5.5.1 |
| T-CAT-026 | integration | catalog with database or fakes | Flag holds and queues | status is held and one queue item was sent | K-5.5.1 |
| T-CAT-027 | integration | catalog with database or fakes | Trust down holds | status is held and the listing is not in search | K-5.5.1 |
| T-CAT-028 | integration | catalog with database or fakes | Slow trust holds | status is held after 2000 ms | K-5.5.1 |
| T-CAT-029 | integration | catalog with database or fakes | Invalid trust response holds | status is held | K-5.5.1 |
| T-CAT-030 | integration | catalog with database or fakes | Moderation down keeps held and retries | the item is sent again and the listing stays held | K-5.5.1 |
| T-WEB-026 | component | web component | Held shown as words | the text Under review is present | K-5.6.1 |
| T-WEB-027 | component | web component | Polling stops on change | polling stops | K-5.6.1 |
| T-ST-002 | component | web component | Server data is not in the store | it holds no listing data | K-5.6.1 |

### Requirement covered by each test

Each ID above covers exactly one requirement. This table is the coverage map.

| Requirement | IDs |
|---|---|
| F-TRU-10 | T-TRU-025, T-TRU-026, T-TRU-027 |
| NF-CI-03 | T-CI-004 |
| NF-ML-01 | T-ML-001 |
| F-TRU-01 | T-TRU-001, T-TRU-002, T-TRU-003 |
| F-TRU-02 | T-TRU-004, T-TRU-005 |
| F-TRU-03 | T-TRU-006, T-TRU-007 |
| F-TRU-04 | T-TRU-008, T-TRU-009, T-TRU-010 |
| F-TRU-05 | T-TRU-011, T-TRU-012, T-TRU-013 |
| F-TRU-06 | T-TRU-014, T-TRU-015, T-TRU-016 |
| F-TRU-08 | T-TRU-020, T-TRU-021, T-TRU-022 |
| F-TRU-09 | T-TRU-023, T-TRU-024 |
| NF-COD-04 | T-COD-005 |
| NF-DAT-04 | T-DAT-008, T-DAT-009 |
| NF-SEC-10 | T-SEC-018, T-SEC-019 |
| F-TRU-11 | T-TRU-028, T-TRU-029 |
| F-CAT-09 | T-CAT-025, T-CAT-026, T-CAT-027, T-CAT-028, T-CAT-029, T-CAT-030 |
| F-WEB-11 | T-WEB-026, T-WEB-027 |
| NF-ST-02 | T-ST-002 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-COD-01. Test titles read `T-xxx-nnn: [trust] ...`.


Also tested here: NF-SEC-15 (T-SEC-028, T-SEC-029) and NF-SEC-17 (T-SEC-032, T-SEC-033). Test titles read `T-xxx-nnn: [trust] ...`.
