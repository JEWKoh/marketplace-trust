# Scenarios for Part 4, orders service. Source: .kiro/specs/part-4-orders/design.md sections 3.2 and 4.1.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs rules).
# The F-ORD scenarios come first, in the order of design.md. The web scenarios (F-WEB-13 to F-WEB-16, NF-ST-03)
# belong to the web feature file of batch 4.3. F-ORD-06 (fraud decision handling) belongs to Part 8: trust scores every
# order and the fail-safe holds it when trust cannot answer (the Part 4 PublishAllScorer is deleted). T-SEC-006 is an API test here because Playwright cannot run in the sandbox
# (DECISIONS.md D-54). T-ORD-004 and T-ZT-010 run on the fakes. The PostgreSQL-only tests are in
# orders/tests/integration/database.test.ts and run in GitHub Actions only.

Feature: Orders service, cart checkout, history, seller view, eligibility and seed data

  @F-ORD-01 @T-ORD-001
  Scenario: Order is placed
    Given two published listings and a buyer
    When the buyer posts the lines and an address
    Then status is 201 and the total equals the catalog prices

  @F-ORD-01 @T-ORD-002
  Scenario: Client price is refused
    Given a buyer
    When the body contains a price or total field
    Then status is 400 E_VALIDATION and nothing is saved

  @F-ORD-01 @T-ORD-003
  Scenario: Own listing is refused
    Given a seller who owns a listing
    When the seller orders it
    Then status is 403 E_FORBIDDEN and nothing is saved

  @F-ORD-01 @T-ORD-004
  Scenario: Catalog down refuses
    Given a catalog that is down
    When an order is posted
    Then status is 503 E_UPSTREAM and nothing is saved

  @F-ORD-02 @T-ORD-005
  Scenario: Demo method is accepted
    Given a valid order
    When the payment method is demo
    Then the order is created and no payment data is stored

  @F-ORD-02 @T-ORD-006
  Scenario: Card-like field is refused
    Given a valid order
    When the body has a cardNumber field or another payment method
    Then status is 400 E_VALIDATION

  @F-ORD-02 @T-ORD-007
  Scenario: Digit run is refused
    Given a valid order
    When the address line contains 16 digits in a row
    Then status is 400 E_VALIDATION

  @F-ORD-03 @T-ORD-008
  Scenario: Own history
    Given a buyer with 3 orders
    When the buyer lists orders
    Then 3 orders are returned newest first

  @F-ORD-03 @T-ORD-009
  Scenario: Other buyer's order
    Given an order of buyer A
    When buyer B requests it
    Then status is 404 E_NOT_FOUND

  @F-ORD-04 @T-ORD-010
  Scenario: Seller sees own lines
    Given an order with lines from two sellers
    When seller A lists orders
    Then only seller A's lines are returned

  @F-ORD-04 @T-ORD-011
  Scenario: Address is never exposed
    Given an order with an address
    When the seller lists orders
    Then the response has no address field

  @F-ORD-05 @T-ORD-012
  Scenario: Confirmed order is eligible
    Given a confirmed order
    When community asks
    Then eligible is true

  @F-ORD-05 @T-ORD-013
  Scenario: Held order is not eligible
    Given a held order
    When community asks
    Then eligible is false

  @F-ORD-05 @T-ORD-014
  Scenario: Other token refused
    Given any state
    When the web or moderation token asks
    Then status is 403 E_FORBIDDEN

  @F-ORD-06 @T-ORD-015
  Scenario: Allow confirms
    Given a fake trust that allows
    When an order is placed
    Then status is published

  @F-ORD-06 @T-ORD-016
  Scenario: Flag holds and queues
    Given a fake trust that flags
    When an order is placed
    Then status is held and one queue item was sent

  @F-ORD-06 @T-ORD-017
  Scenario: Trust down holds
    Given a trust that refuses connections
    When an order is placed
    Then status is held

  @F-ORD-06 @T-ORD-018
  Scenario: Slow trust holds
    Given a trust that answers after 2500 ms
    When an order is placed
    Then status is held after 2000 ms

  @F-ORD-06 @T-ORD-019
  Scenario: Moderation down retries
    Given a flagged order and moderation down
    When 60 seconds pass on a fake clock
    Then the item is resent and the order stays held

  @F-ORD-07 @T-ORD-020
  Scenario: Moderation confirms an order
    Given a held order
    When the moderation token sets published
    Then status is published and a repeat is success

  @F-ORD-07 @T-ORD-021
  Scenario: Seed is idempotent
    Given the seed has run
    When it runs again
    Then there are still 6 orders

  @NF-SEC-01 @T-SEC-001
  Scenario: Unknown field is rejected
    Given a body or query with an unknown field
    When it is sent to any endpoint
    Then status is 400 E_VALIDATION

  @NF-SEC-01 @T-SEC-002
  Scenario: Upstream body is validated
    Given identity or catalog answers with a malformed body
    When orders reads it
    Then it returns unavailable

  @NF-SEC-02 @T-SEC-003
  Scenario: Injection strings are data
    Given text with SQL fragments in an address and a title
    When an order is placed and read back
    Then it equals the input and no table changed

  @NF-SEC-02 @T-SEC-004
  Scenario: Static check for joined SQL
    Given the orders source
    When every file is read
    Then no SQL string is joined from variables

  @NF-SEC-03 @T-SEC-005
  Scenario: Role matrix
    Given every endpoint, caller and role
    When each combination calls it
    Then only the listed ones succeed

  @NF-SEC-03 @T-SEC-006
  Scenario: Proxy is not the only check
    Given a call that skips web
    When it posts an order directly
    Then status is 401 or 403 and nothing is saved

  @NF-SEC-04 @T-SEC-007
  Scenario: Address limit holds
    Given 600 requests per address in 60 seconds is the limit
    When the limit is passed
    Then status is 429 E_RATE_LIMIT before the body is read

  @NF-SEC-04 @T-SEC-008
  Scenario: Client IP limit holds
    Given 120 requests per client IP in 60 seconds is the limit
    When the limit is passed on a user endpoint
    Then status is 429 E_RATE_LIMIT

  @NF-SEC-05 @T-SEC-009
  Scenario: Big body is refused
    Given a body of more than 16384 bytes
    When it is posted
    Then status is 413 E_TOO_LARGE

  @NF-SEC-05 @T-SEC-010
  Scenario: Field cap is enforced
    Given an address field, a quantity, a line count or a cookie over its cap
    When it is sent
    Then status is 400 E_VALIDATION

  @NF-SEC-11 @T-SEC-020
  Scenario: No HTML is built or injected
    Given the orders source
    When every file is read
    Then none builds or injects HTML

  @NF-SEC-11 @T-SEC-021
  Scenario: Text is stored unchanged
    Given an address with a script tag and quotes
    When a buyer posts it
    Then it equals the input when read back

  @NF-SEC-15 @T-SEC-028
  Scenario: Internal error is generic
    Given a store that fails with a path and a token in its message
    When a request reaches it
    Then the answer is 500 E_INTERNAL with the fixed message and no path, stack or token

  @NF-SEC-15 @T-SEC-029
  Scenario: Error log line has no stack
    Given the same failing store
    When the log line is read
    Then it has only the fixed fields and no stack or path

  @NF-SEC-17 @T-SEC-032
  Scenario: Service binds to loopback
    Given the configuration
    When the service listens
    Then the address is 127.0.0.1

  @NF-SEC-17 @T-SEC-033
  Scenario: No CORS header is sent
    Given a request with an Origin header
    When the service answers
    Then there is no Access-Control-Allow-Origin header

  @NF-ZT-01 @T-ZT-001
  Scenario: Missing token
    Given any endpoint
    When it is called without a token
    Then status is 401 E_SERVICE_AUTH

  @NF-ZT-01 @T-ZT-002
  Scenario: Constant time compare
    Given the token check source
    When it is read
    Then it uses timingSafeEqual

  @NF-ZT-02 @T-ZT-003
  Scenario: Wrong link token
    Given a token of another link
    When it is sent
    Then status is 401 E_SERVICE_AUTH

  @NF-ZT-02 @T-ZT-004
  Scenario: Service holds only its tokens
    Given SPEC.md section 15
    When the configuration is read
    Then the tokens match the row for orders

  @NF-ZT-03 @T-ZT-005
  Scenario: Endpoint allow-list
    Given a valid token for another endpoint group
    When it is used
    Then status is 403 E_FORBIDDEN

  @NF-ZT-03 @T-ZT-006
  Scenario: Moderation may only set status
    Given the moderation token
    When it tries to change a total, an address or a buyer
    Then status is 403 E_FORBIDDEN or 400 E_VALIDATION and nothing changes

  @NF-ZT-04 @T-ZT-007
  Scenario: Actor field is rejected
    Given a body with an actor or owner field
    When it is posted
    Then status is 400 E_VALIDATION

  @NF-ZT-04 @T-ZT-008
  Scenario: Service writes are attributed
    Given a status change made with the moderation token
    When the log line is read
    Then the caller is the service name moderation

  @NF-ZT-05 @T-ZT-009
  Scenario: Bad upstream body
    Given identity or catalog answers with a body that fails its schema
    When orders reads it
    Then it returns unavailable

  @NF-ZT-05 @T-ZT-010
  Scenario: Bad body keeps item held
    Given a scorer answer that fails its schema
    When a buyer places an order
    Then the order is held

  @NF-ZT-06 @T-ZT-011
  Scenario: Missing token stops start
    Given a missing token variable
    When the service starts
    Then it exits with code 1 and names the variable

  @NF-ZT-06 @T-ZT-012
  Scenario: Short token stops start
    Given a token shorter than 32 characters
    When the service starts
    Then it exits with code 1

  @NF-ZT-06 @T-ZT-013
  Scenario: No bypass flag
    Given the orders source
    When every file is read
    Then no bypass flag is found

  @NF-FS-01 @T-FS-001
  Scenario: Other users see nothing
    Given held and blocked orders
    When other users read lists and details
    Then nothing of them is returned

  @NF-FS-01 @T-FS-002
  Scenario: Owner sees status
    Given a buyer with orders in three statuses
    When the buyer lists them
    Then all are returned with status words

  @NF-FS-02 @T-FS-003
  Scenario: Timeout is honoured
    Given a service that does not answer
    When orders calls it
    Then it fails after 2000 ms

  @NF-FS-02 @T-FS-004
  Scenario: Identity timeout
    Given identity does not answer
    When orders resolves a session
    Then it fails after 1000 ms

  @NF-OBS-01 @T-OBS-001
  Scenario: Request id is echoed
    Given a valid request id
    When a request carries it
    Then the same id is in the header and the error body

  @NF-OBS-01 @T-OBS-002
  Scenario: Request id is created
    Given no or an invalid request id
    When a request is sent
    Then a new UUID is in the header and the error body

  @NF-OBS-02 @T-OBS-003
  Scenario: Health is open and minimal
    Given no token
    When health is requested
    Then the body is exactly status ok

  @NF-OBS-02 @T-OBS-004
  Scenario: Health fails without database
    Given a database that does not answer
    When health is requested
    Then status is 503

  @NF-OBS-03 @T-OBS-005
  Scenario: Canary text is not logged
    Given a canary string in every input
    When requests are made
    Then the captured log lines do not contain the canary

  @NF-OBS-03 @T-OBS-006
  Scenario: Log fields are fixed
    Given a log entry with extra fields
    When it is formatted
    Then it has exactly the allowed keys

  @NF-DAT-03 @T-DAT-005
  Scenario: Applies in order
    Given two migration files
    When the runner runs
    Then both apply in order and are recorded

  @NF-DAT-03 @T-DAT-006
  Scenario: Changed file is refused
    Given an applied file that changed
    When the runner runs
    Then it stops with an error and applies nothing

  @NF-DAT-03 @T-DAT-007
  Scenario: Runner copies are identical
    Given the runner of each service
    When they are compared
    Then they match

  @NF-COD-01 @T-COD-001
  Scenario: Layer check
    Given the orders source
    When imports are read
    Then no layer imports upwards

  @NF-COD-01 @T-COD-002
  Scenario: Fakes pass the same suite
    Given the memory fake and PostgreSQL
    When the same store suite runs
    Then both pass

  @NF-COD-03 @T-COD-004
  Scenario: Nothing written on invalid input
    Given invalid order bodies
    When they are posted
    Then the row count is unchanged
