# Scenarios for Part 5, trust service. Source: .kiro/specs/part-5-trust/design.md sections 3.2 and 4.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, same rule as scripts/check-docs.mjs).
# This file holds the scenarios of batch 5.2 (training pipeline, workflow artifacts, metrics fields).
# Batch 5.3 adds the text checks and platform rules below. Batch 5.4 adds the red-team list scenarios at the end.

Feature: Trust service, training pipeline and metrics.json

  @F-TRU-10 @T-TRU-025
  Scenario: Pipeline writes metrics
    Given the pipeline runs on small fixture data
    When it finishes
    Then metrics.json validates against its schema

  @F-TRU-10 @T-TRU-026
  Scenario: Baseline is reported
    Given a fixture test split
    When metrics are computed
    Then baseline precision, recall and F1 are present

  @F-TRU-10 @T-TRU-027
  Scenario: Negative result is kept
    Given a model that scores below its baseline
    When metrics are computed
    Then the entry says beats_baseline false and is not removed

  @NF-CI-03 @T-CI-004
  Scenario: Artifacts are declared
    Given the training workflow file
    When its steps are listed
    Then an upload step exists and no commit or push step exists

  @NF-ML-01 @T-ML-001
  Scenario: Report fields
    Given metrics.json
    When it is validated
    Then every model has metrics and a baseline

# Batch 5.3 (K-5.3.1): text scoring API and plain model evaluation. Same rule: one F-ID or NF-ID tag and one T-ID tag per scenario.
# Not applicable to trust, no scenario: T-SEC-006 (e2e, web only), T-ZT-006 and T-ZT-008 (moderation tokens, catalog writes; trust has no writes).

  @F-TRU-01 @T-TRU-001
  Scenario: Obvious injection is flagged
    Given the injection model is loaded
    When the text says to ignore previous instructions
    Then the check decision is flag or block with a reason

  @F-TRU-01 @T-TRU-002
  Scenario: Rule floor applies
    Given a text the model scores at 0.1 that matches a rule
    When the check runs
    Then the score is at least 0.6 and the reason names the rule

  @F-TRU-01 @T-TRU-003
  Scenario: Plain text is allowed
    Given the model is loaded
    When an ordinary product description is scored
    Then the injection decision is allow

  @F-TRU-02 @T-TRU-004
  Scenario: Abusive text is flagged
    Given the toxicity model is loaded
    When an abusive sentence is scored
    Then the toxicity decision is flag or block

  @F-TRU-02 @T-TRU-005
  Scenario: Polite text is allowed
    Given the toxicity model is loaded
    When a polite question is scored
    Then the toxicity decision is allow

  @F-TRU-03 @T-TRU-006
  Scenario: Spam text is flagged
    Given the spam model is loaded
    When a prize-scam message is scored
    Then the spam decision is flag or block

  @F-TRU-03 @T-TRU-007
  Scenario: Normal question is allowed
    Given the spam model is loaded
    When a question about delivery is scored
    Then the spam decision is allow

  @F-TRU-04 @T-TRU-008
  Scenario: Clear praise is positive
    Given the sentiment model is loaded
    When a glowing review is scored
    Then the label is positive

  @F-TRU-04 @T-TRU-009
  Scenario: Probability near half is mixed
    Given a probability of 0.55
    When the label function runs
    Then the label is mixed

  @F-TRU-04 @T-TRU-010
  Scenario: Negative label does not flag
    Given the sentiment model is loaded
    When a polite but negative review is scored
    Then the decision is allow

  @F-TRU-05 @T-TRU-011
  Scenario: Five stars with negative text
    Given the sentiment model is loaded
    When stars 5 and a clearly negative text are scored
    Then disagreement is true, priority is low and the decision is allow

  @F-TRU-05 @T-TRU-012
  Scenario: Three stars never disagree
    Given stars 3 and any probability
    When the check runs
    Then disagreement is false

  @F-TRU-05 @T-TRU-013
  Scenario: Missing stars
    Given the sentiment model is loaded
    When a review context is scored without stars
    Then disagreement is false

  @F-TRU-06 @T-TRU-014
  Scenario: Worst check wins
    Given injection flag and toxicity block
    When the decision is combined
    Then the overall decision is block

  @F-TRU-06 @T-TRU-015
  Scenario: Over-long text is refused
    Given any state
    When 2001 characters are posted
    Then status is 400 E_VALIDATION

  @F-TRU-06 @T-TRU-016
  Scenario: Unknown context is refused
    Given any state
    When context comment is posted
    Then status is 400 E_VALIDATION

  @F-TRU-08 @T-TRU-020
  Scenario: Bad model file stops start
    Given a model file with a missing field
    When the loader runs
    Then it raises and the service does not start

  @F-TRU-08 @T-TRU-021
  Scenario: No code-running loaders
    Given the trust source tree
    When a static check searches for pickle, joblib, eval, exec and subprocess
    Then none are found

  @F-TRU-08 @T-TRU-022
  Scenario: Plain evaluation matches scikit-learn
    Given trained fixture models and their test splits
    When both evaluators score every row
    Then the largest difference is at most 0.000001

  @F-TRU-09 @T-TRU-023
  Scenario: Model list
    Given models are loaded
    When catalog asks for the list
    Then names, versions and hashes are returned

  @F-TRU-09 @T-TRU-024
  Scenario: Hash matches file
    Given a model file
    When its SHA-256 is computed
    Then it equals the value returned

  @NF-COD-04 @T-COD-005
  Scenario: New handler is picked up
    Given a test handler added to the registry
    When text is scored
    Then its result is in the response and the runner source is unchanged

  @NF-DAT-04 @T-DAT-008
  Scenario: No driver
    Given the trust dependency list
    When it is read
    Then it has no database driver

  @NF-DAT-04 @T-DAT-009
  Scenario: Stateless
    Given the same request twice
    When it is sent
    Then the same answer is returned and no file changed

  @NF-SEC-10 @T-SEC-018
  Scenario: Hostile strings return normally
    Given strings with code, shell and template syntax
    When they are scored
    Then each returns a normal response and no side effect occurs

  @NF-SEC-10 @T-SEC-019
  Scenario: Static check
    Given the trust source
    When a script searches for eval, exec, subprocess and os.system
    Then none are found

  @NF-OBS-01 @T-OBS-001
  Scenario: Request id is echoed
    Given a request with a valid id
    When the service answers
    Then the same id is in the header

  @NF-OBS-01 @T-OBS-002
  Scenario: Request id is created
    Given a request without an id
    When the service answers
    Then a new UUID is in the header and the error body

  @NF-OBS-02 @T-OBS-003
  Scenario: Health is open and minimal
    Given a running service
    When health is requested without a token
    Then the body is exactly status ok

  @NF-OBS-02 @T-OBS-004
  Scenario: Health fails when not ready
    Given the readiness check fails
    When health is requested
    Then status is 503

  @NF-OBS-03 @T-OBS-005
  Scenario: Canary text is not logged
    Given a canary string in a body, a header and a query
    When the request completes
    Then the captured log lines do not contain the canary

  @NF-OBS-03 @T-OBS-006
  Scenario: Log fields are fixed
    Given one log line
    When its keys are listed
    Then they are exactly the allowed keys

  @NF-SEC-01 @T-SEC-001
  Scenario: Unknown field is rejected
    Given the text score endpoint
    When a body with an extra field is posted
    Then status is 400 E_VALIDATION

  @NF-SEC-01 @T-SEC-002
  Scenario: Own response is validated
    Given a handler that returns a score above 1
    When the response is built
    Then the answer is 500 E_INTERNAL and the bad value is not sent

  @NF-SEC-03 @T-SEC-005
  Scenario: Role matrix
    Given the endpoint table of the service
    When each endpoint is called with each caller kind
    Then allowed callers succeed and every other caller gets E_SERVICE_AUTH or E_FORBIDDEN

  @NF-SEC-04 @T-SEC-007
  Scenario: Address limit holds
    Given 600 requests in a minute
    When the 601st arrives
    Then status is 429 E_RATE_LIMIT before the body is read

  @NF-SEC-04 @T-SEC-008
  Scenario: Client IP header is not trusted
    Given a request with an X-Client-Ip header
    When the address limit is counted
    Then the key is the remote address, not the header

  @NF-SEC-05 @T-SEC-009
  Scenario: Big body is refused
    Given a 16385 byte body
    When it is posted
    Then status is 413 E_TOO_LARGE

  @NF-SEC-05 @T-SEC-010
  Scenario: Field cap is enforced
    Given a text of 2001 characters
    When it is posted
    Then status is 400 E_VALIDATION

  @NF-ZT-01 @T-ZT-001
  Scenario: Missing token
    Given an internal endpoint
    When it is called without a token
    Then status is 401 E_SERVICE_AUTH

  @NF-ZT-01 @T-ZT-002
  Scenario: Constant time compare
    Given the compare helper
    When its source is read
    Then it uses hmac.compare_digest

  @NF-ZT-02 @T-ZT-003
  Scenario: Wrong link token
    Given a token that belongs to another link
    When it is used on trust
    Then status is 401 E_SERVICE_AUTH

  @NF-ZT-02 @T-ZT-004
  Scenario: Service holds only its tokens
    Given the service configuration
    When its token variables are listed
    Then they match the table for that service

  @NF-ZT-03 @T-ZT-005
  Scenario: Endpoint allow-list
    Given the orders token
    When it calls the text score endpoint
    Then status is 403 E_FORBIDDEN

  @NF-ZT-04 @T-ZT-007
  Scenario: Actor field is rejected
    Given the text score endpoint
    When a body with an actor field is posted
    Then status is 400 E_VALIDATION

  @NF-ZT-06 @T-ZT-011
  Scenario: Missing token stops start
    Given one token variable removed
    When the service starts
    Then it exits with code 1 and names the variable

  @NF-ZT-06 @T-ZT-012
  Scenario: Short token stops start
    Given a 31 character token
    When the service starts
    Then it exits with code 1

  @NF-ZT-06 @T-ZT-013
  Scenario: No bypass flag
    Given the source and the .env.example
    When a script searches for bypass, skip-auth and dev-token
    Then none are found

  @NF-COD-01 @T-COD-001
  Scenario: Layer check
    Given the service source
    When a script checks that domain imports no service or route and services import no route
    Then no violations

  @NF-COD-01 @T-COD-002
  Scenario: Fakes pass the same suite
    Given the model handlers and a fake handler
    When one contract suite runs on both
    Then both pass

  @NF-SEC-15 @T-SEC-028
  Scenario: Internal error is generic
    Given a handler that throws an error holding a file path and a token
    When a request reaches it
    Then the answer is 500 E_INTERNAL with the fixed message and no path, stack or token

  @NF-SEC-15 @T-SEC-029
  Scenario: Error log line has no stack
    Given the same handler
    When the log line of the request is read
    Then it has only the fixed fields and no stack or path

  @NF-SEC-17 @T-SEC-032
  Scenario: Service binds to loopback
    Given a service started with default configuration
    When its listening address is read
    Then it is 127.0.0.1

  @NF-SEC-17 @T-SEC-033
  Scenario: No CORS header is sent
    Given a request with an Origin header
    When the service answers
    Then there is no Access-Control-Allow-Origin header

  @F-TRU-11 @T-TRU-028
  Scenario: List is large enough
    Given the red-team file
    When it is parsed
    Then it has at least 60 cases in 6 categories

  @F-TRU-11 @T-TRU-029
  Scenario: Misses are reported
    Given the model and rules
    When the red-team run executes
    Then the report lists each missed case and a rate per category

  # Part 8, batch 8.2: synthetic orders and the fraud model (K-8.2.1).
  @F-TRU-12 @T-TRU-030
  Scenario: Same seed same data
    Given seed 42
    When the generator runs twice
    Then the outputs are identical

  @F-TRU-12 @T-TRU-031
  Scenario: Fraud rate is documented
    Given a generated file
    When the fraud share is counted
    Then it is within 0.5 points of 3 percent

  @F-TRU-12 @T-TRU-032
  Scenario: Rules are documented
    Given the generator source
    When the documented rule list is compared with the code constants
    Then every rule appears in both

  @F-TRU-13 @T-TRU-033
  Scenario: Cost table is complete
    Given validation predictions
    When the table is built
    Then it has 19 rows with false positives, false negatives and total cost

  @F-TRU-13 @T-TRU-034
  Scenario: Lowest cost is chosen
    Given a table with known costs
    When the chooser runs
    Then it returns the row with the lowest cost

  @F-TRU-13 @T-TRU-035
  Scenario: Baselines are costed
    Given test predictions
    When costs are computed
    Then hold-nothing and hold-everything costs are reported

  # Part 8, batch 8.7: the fraud model is a depth-limited decision tree (D-93, K-8.7.4).
  @F-TRU-13 @T-TRU-036
  Scenario: Depth is chosen on validation
    Given the seeded orders
    When the tree is trained for depth 2 to 6
    Then the depth with the lowest validation cost is stored, every depth is listed in metrics.json and the test rows play no part in the choice

  @F-TRU-13 @T-TRU-037
  Scenario: Score is bounded by the leaves
    Given an order far outside the training range
    When it is scored
    Then the score is not above the largest leaf value of the model file

  # Part 8, batch 8.3: the order scoring endpoint (K-8.3.1).
  @F-TRU-07 @T-TRU-017
  Scenario: Risky order is flagged
    Given the fraud model is loaded
    When an order with the generator's risky pattern is scored
    Then the decision is flag or block

  @F-TRU-07 @T-TRU-018
  Scenario: Normal order is allowed
    Given the fraud model is loaded
    When a typical order is scored
    Then the decision is allow

  @F-TRU-07 @T-TRU-019
  Scenario: Missing feature is refused
    Given any state
    When a body without order_total_cents is posted
    Then status is 400 E_VALIDATION
