# Scenarios for Part 7 batch 7.2, the moderation service. Source: .kiro/specs/part-7-moderation/design.md sections 3.2 and 4 and the platform pattern tests.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs rules).
# T-MOD-012 and the PostgreSQL parts of T-DAT-005 and T-DAT-006 are in moderation/tests/integration/database.test.ts and run in GitHub Actions only.

Feature: Moderation service, queue, decisions and audit log

  @F-MOD-01 @T-MOD-001
  Scenario: Item is stored
    Given the catalog token
    When a flagged listing item is posted
    Then status is 201 and the item is open

  @F-MOD-01 @T-MOD-002
  Scenario: Duplicate is idempotent
    Given an item already stored
    When the same item is posted again
    Then status is 200 with the same id and one row

  @F-MOD-01 @T-MOD-003
  Scenario: Token cannot claim another source
    Given the catalog token
    When an item with source service community is posted
    Then status is 403 E_FORBIDDEN

  @F-MOD-02 @T-MOD-004
  Scenario: Queue order
    Given one old low item and one new normal item
    When a moderator lists the queue
    Then the normal item comes first

  @F-MOD-02 @T-MOD-005
  Scenario: Buyer is refused
    Given a buyer session
    When the buyer lists the queue
    Then status is 403 E_FORBIDDEN

  @F-MOD-02 @T-MOD-006
  Scenario: Anonymous is refused
    Given no session
    When the queue is requested
    Then status is 401 E_UNAUTHENTICATED

  @F-MOD-03 @T-MOD-007
  Scenario: Approve publishes
    Given an open item and a fake owner
    When a moderator approves with a note
    Then the owner received published and the item is approved

  @F-MOD-03 @T-MOD-008
  Scenario: Owner down keeps item open
    Given a fake owner that refuses connections
    When a moderator rejects
    Then status is 503 E_UPSTREAM and the item is open

  @F-MOD-03 @T-MOD-009
  Scenario: Closed item is final
    Given an approved item
    When a moderator rejects it
    Then status is 409 E_CONFLICT

  @F-MOD-03 @T-MOD-010
  Scenario: Long note is refused
    Given an open item
    When a note of 501 characters is posted
    Then status is 400 E_VALIDATION

  @F-MOD-04 @T-MOD-011
  Scenario: Entry is written
    Given a decision
    When the log is read
    Then one entry names the moderator and the decision

  @F-MOD-04 @T-MOD-012
  Scenario: Role cannot rewrite
    Given the moderation database role
    When it runs UPDATE and DELETE on the audit table
    Then both fail with a permission error

  @F-MOD-04 @T-MOD-013
  Scenario: Actor comes from the session
    Given a body that contains an actor field
    When a moderator posts a decision
    Then status is 400 E_VALIDATION and the audit actor is the session user

  @F-MOD-05 @T-MOD-014
  Scenario: Resend after recovery
    Given an owner that held an item while moderation was down
    When moderation starts and 60 seconds pass
    Then one queue item exists

  @F-MOD-05 @T-MOD-015
  Scenario: Low priority item keeps owner status
    Given a published review sent with priority low
    When the item is stored
    Then the owner status stays published

  @NF-OBS-01 @T-OBS-001
  Scenario: Valid request id is echoed
    Given a request with a valid request id
    When it is answered
    Then the same id is in the header and in the error body

  @NF-OBS-01 @T-OBS-002
  Scenario: Invalid request id is replaced
    Given a request with a missing or invalid request id
    When it is answered
    Then a new UUID is used

  @NF-OBS-02 @T-OBS-003
  Scenario: Health is open
    Given no token
    When health is requested
    Then status is ok and nothing else is said

  @NF-OBS-02 @T-OBS-004
  Scenario: Health fails without database
    Given a database that does not answer
    When health is requested
    Then status is 503

  @NF-OBS-03 @T-OBS-005
  Scenario: Canary text is not logged
    Given requests that carry a canary text
    When the log is read
    Then the canary, the tokens and the cookie are absent

  @NF-OBS-03 @T-OBS-006
  Scenario: Log lines have fixed fields
    Given a log entry with extra fields
    When it is formatted
    Then only the fixed fields remain

  @NF-SEC-01 @T-SEC-001
  Scenario: Unknown field is refused
    Given a body or query with an unknown field
    When it is sent
    Then status is 400 E_VALIDATION

  @NF-SEC-01 @T-SEC-002
  Scenario: Upstream body is validated
    Given an answer from identity or an owner that fails its schema
    When the client reads it
    Then the client reports unavailable

  @NF-SEC-02 @T-SEC-003
  Scenario: Injection strings stay data
    Given text with SQL injection strings
    When it is stored and read
    Then it is returned unchanged

  @NF-SEC-02 @T-SEC-004
  Scenario: Static check for joined SQL
    Given the source files
    When they are scanned
    Then no SQL string is joined from variables

  @NF-SEC-03 @T-SEC-005
  Scenario: Role matrix
    Given every caller and role
    When each endpoint is called
    Then only the listed ones succeed

  @NF-SEC-03 @T-SEC-006
  Scenario: Direct call is refused
    Given a decision without the web token
    When it is sent
    Then status is 401 or 403

  @NF-SEC-04 @T-SEC-007
  Scenario: Address limit
    Given more than the address limit of requests
    When one more arrives
    Then status is 429 before the body is read

  @NF-SEC-04 @T-SEC-008
  Scenario: Client IP limit
    Given more than the client IP limit of user requests
    When one more arrives
    Then status is 429 on user endpoints only

  @NF-SEC-05 @T-SEC-009
  Scenario: Large body is refused
    Given a body over 16384 bytes
    When it is posted
    Then status is 413 E_TOO_LARGE

  @NF-SEC-05 @T-SEC-010
  Scenario: Field over its cap is refused
    Given a field over its cap
    When it is posted
    Then status is 400 E_VALIDATION

  @NF-SEC-11 @T-SEC-020
  Scenario: No HTML is injected
    Given the source files
    When they are scanned
    Then none builds or injects HTML

  @NF-SEC-11 @T-SEC-021
  Scenario: Text is stored unchanged
    Given text with a script tag and quotes
    When it is stored
    Then it equals the input

  @NF-SEC-15 @T-SEC-028
  Scenario: Internal error is generic
    Given a store that fails with a path and a token
    When a request reaches it
    Then the answer is 500 E_INTERNAL with the fixed message

  @NF-SEC-15 @T-SEC-029
  Scenario: Error log line has no stack
    Given the same failure
    When the log is read
    Then it has only the fixed fields

  @NF-SEC-17 @T-SEC-032
  Scenario: Service binds to loopback
    Given the configured address
    When the service listens
    Then it is 127.0.0.1

  @NF-SEC-17 @T-SEC-033
  Scenario: No CORS header is sent
    Given a request with an Origin header
    When it is answered
    Then there is no Access-Control-Allow-Origin header

  @NF-ZT-01 @T-ZT-001
  Scenario: Missing token is refused
    Given no token
    When any endpoint is called
    Then status is 401 E_SERVICE_AUTH

  @NF-ZT-01 @T-ZT-002
  Scenario: Constant-time compare
    Given the token check
    When its source is read
    Then timingSafeEqual is used and no === on tokens

  @NF-ZT-02 @T-ZT-003
  Scenario: Token of another link is refused
    Given a token for another link
    When an endpoint is called
    Then status is 401 E_SERVICE_AUTH

  @NF-ZT-02 @T-ZT-004
  Scenario: Only the listed tokens are held
    Given SPEC.md section 15
    When the configuration is read
    Then the tokens match the list

  @NF-ZT-03 @T-ZT-005
  Scenario: Token outside its list
    Given a valid token of another service
    When a web endpoint is called
    Then status is 403 E_FORBIDDEN

  @NF-ZT-03 @T-ZT-006
  Scenario: Owner token can only post items
    Given an owner token
    When it decides, reads an item or the audit log
    Then status is 403 and nothing changes

  @NF-ZT-04 @T-ZT-007
  Scenario: Actor field is refused
    Given a body with an actor field
    When it is posted
    Then status is 400 E_VALIDATION

  @NF-ZT-04 @T-ZT-008
  Scenario: Service write is logged by name
    Given a write with a service token
    When the log is read
    Then the service name is logged

  @NF-ZT-05 @T-ZT-009
  Scenario: Bad upstream body is unavailable
    Given an answer that fails its schema
    When the client reads it
    Then it returns unavailable

  @NF-ZT-05 @T-ZT-010
  Scenario: Bad owner body keeps the item open
    Given an owner that answers with a bad body
    When a moderator decides
    Then the item stays open

  @NF-ZT-06 @T-ZT-011
  Scenario: Missing token stops the start
    Given a missing token
    When the service starts
    Then it exits with code 1 and names the variable

  @NF-ZT-06 @T-ZT-012
  Scenario: Short token stops the start
    Given a token under 32 characters
    When the service starts
    Then it exits with code 1

  @NF-ZT-06 @T-ZT-013
  Scenario: No bypass flag
    Given the source files
    When they are scanned
    Then none is found

  @NF-DAT-03 @T-DAT-005
  Scenario: Migrations apply in order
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
    Given every service
    When the runners are compared
    Then they match

  @NF-FS-01 @T-FS-001
  Scenario: Other users see nothing
    Given items in the queue
    When another user asks for them
    Then nothing is returned

  @NF-FS-01 @T-FS-002
  Scenario: Moderator sees status in words
    Given items in several statuses
    When a moderator lists them
    Then all are returned with status words

  @NF-FS-02 @T-FS-003
  Scenario: Timeout is honoured
    Given an owner that answers after 2500 ms
    When the call is made
    Then it fails after 2000 ms

  @NF-FS-02 @T-FS-004
  Scenario: Identity timeout
    Given identity that answers after 1500 ms
    When the call is made
    Then it fails after 1000 ms

  @NF-COD-01 @T-COD-001
  Scenario: Layer check
    Given the source files
    When their imports are read
    Then no layer imports upwards

  @NF-COD-01 @T-COD-002
  Scenario: Fakes pass the same suite
    Given the memory store and PostgreSQL
    When the store suite runs
    Then both pass

  @NF-COD-03 @T-COD-004
  Scenario: Nothing written on invalid input
    Given invalid input
    When it is posted
    Then the table row count is unchanged
