# Scenarios for Part 3, catalog service. Source: .kiro/specs/part-3-catalog/design.md sections 3.2 and 4.1.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs rules).
# The F-CAT scenarios come first, in the order of design.md. The web page scenarios (F-WEB-03 to F-WEB-08, F-WEB-21)
# belong to the web feature file of batch 3.3. T-SEC-006 is an API test here because Playwright cannot run in the
# sandbox (DECISIONS.md D-54). The F-CAT-09 scenarios at the end belong to Part 5 (batch 5.5, DECISIONS.md D-67).

Feature: Catalog service, categories, listings, search and seed data

  @F-CAT-01 @T-CAT-001
  Scenario: Categories are listed
    Given the seed has run
    When a visitor asks for categories
    Then 4 categories are returned

  @F-CAT-01 @T-CAT-002
  Scenario: Home feed has 8 newest published
    Given 12 published listings with different dates
    When a visitor asks for the home feed
    Then the 8 newest are returned in order

  @F-CAT-01 @T-CAT-003
  Scenario: Held listings stay out of the feed
    Given one held listing
    When a visitor asks for the home feed
    Then the held listing is absent

  @F-CAT-02 @T-CAT-004
  Scenario: Text search matches title
    Given a published listing titled Stoneware Mug
    When a visitor searches mug
    Then the listing is returned

  @F-CAT-02 @T-CAT-005
  Scenario: Filters combine
    Given listings in two categories and prices
    When a visitor sets category and price range
    Then only listings matching both are returned

  @F-CAT-02 @T-CAT-006
  Scenario: Unknown sort is refused
    Given any state
    When a visitor sorts by rating
    Then status is 400 E_VALIDATION

  @F-CAT-02 @T-CAT-007
  Scenario: Wildcard text is literal
    Given a published listing
    When a visitor searches for a percent sign
    Then no listing matches unless its text contains a percent sign

  @F-CAT-03 @T-CAT-008
  Scenario: Published detail is public
    Given a published listing
    When a visitor requests it
    Then status is 200 with all fields

  @F-CAT-03 @T-CAT-009
  Scenario: Held listing is hidden from others
    Given a held listing
    When another user requests it
    Then status is 404 E_NOT_FOUND

  @F-CAT-03 @T-CAT-010
  Scenario: Owner sees own held listing
    Given a held listing
    When its owner requests it
    Then status is 200 and status is held

  @F-CAT-04 @T-CAT-011
  Scenario: Seller creates a listing
    Given a signed-in seller
    When the seller posts a valid listing
    Then status is 201 and the listing has an owner and a status

  @F-CAT-04 @T-CAT-012
  Scenario: Buyer cannot create
    Given a signed-in buyer
    When the buyer posts a listing
    Then status is 403 E_FORBIDDEN

  @F-CAT-04 @T-CAT-013
  Scenario: Unknown picture is refused
    Given a signed-in seller
    When the seller posts picture key custom-upload
    Then status is 400 E_VALIDATION and no row is written

  @F-CAT-05 @T-CAT-014
  Scenario: Edit triggers a new score
    Given a published listing
    When the owner changes the description
    Then the scorer is called and the status is set again

  @F-CAT-05 @T-CAT-031
  Scenario: Edit of a blocked, held or archived listing is refused
    Given a blocked, a held and an archived listing
    When the owner edits each of them
    Then status is 409 E_CONFLICT and nothing changes

  @F-CAT-05 @T-CAT-015
  Scenario: Archived listing leaves search
    Given a published listing
    When the owner archives it
    Then search no longer returns it

  @F-CAT-05 @T-CAT-016
  Scenario: Other seller cannot edit
    Given a published listing of seller A
    When seller B edits it
    Then status is 403 E_FORBIDDEN

  @F-CAT-06 @T-CAT-017
  Scenario: Public seller listing
    Given a seller with 3 published and 1 held listing
    When a visitor asks for the seller listings
    Then 3 are returned

  @F-CAT-06 @T-CAT-018
  Scenario: Own listing list shows every status
    Given the same seller
    When the seller asks for own listings
    Then 4 are returned with statuses

  @F-CAT-07 @T-CAT-019
  Scenario: Moderation publishes a held listing
    Given a held listing
    When the moderation token sets published
    Then status is published

  @F-CAT-07 @T-CAT-020
  Scenario: Repeat request is idempotent
    Given a listing already published by moderation
    When the same call is repeated
    Then status is 200 and nothing changes

  @F-CAT-07 @T-CAT-021
  Scenario: Orders token cannot set status
    Given a held listing
    When the orders token tries to set published
    Then status is 403 E_FORBIDDEN and the listing stays held

  @F-CAT-08 @T-CAT-022
  Scenario: Pictures are listed
    Given any state
    When a visitor asks for pictures
    Then 12 keys with alt text are returned

  @F-CAT-08 @T-CAT-023
  Scenario: Seed is idempotent
    Given an empty schema
    When the seed runs twice
    Then the table counts are 4 categories and 12 listings after both runs

  @F-CAT-08 @T-CAT-024
  Scenario: Seed needs its variables
    Given no seed variable is set
    When the seed runs
    Then it exits with code 1 and no rows exist

  @NF-SEC-01 @T-SEC-001
  Scenario: Unknown field is rejected
    Given a signed-in seller
    When a body or query holds a field the schema does not list
    Then status is 400 E_VALIDATION

  @NF-SEC-01 @T-SEC-002
  Scenario: Upstream body is validated
    Given identity answers with a body that fails its schema
    When the catalog asks identity to resolve a session
    Then the client reports unavailable

  @NF-SEC-02 @T-SEC-003
  Scenario: Injection strings are data
    Given a signed-in seller
    When a listing and a search hold SQL text
    Then the tables still exist and the text is stored unchanged

  @NF-SEC-02 @T-SEC-004
  Scenario: Static check for joined SQL
    Given the catalog source
    When every file is read
    Then no SQL string is joined from variables

  @NF-SEC-03 @T-SEC-005
  Scenario: Role matrix
    Given every endpoint and caller
    When each caller and role tries each endpoint
    Then allowed callers succeed and every other caller gets E_UNAUTHENTICATED or E_FORBIDDEN

  @NF-SEC-03 @T-SEC-006
  Scenario: Proxy is not the only check
    Given a call that skips web
    When it is sent to the service
    Then the service still refuses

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
    Given a title, description, search text or cookie over its cap
    When it is sent
    Then status is 400 E_VALIDATION

  @NF-SEC-11 @T-SEC-020
  Scenario: No HTML is built or injected
    Given the catalog source
    When every file is read
    Then none builds or injects HTML

  @NF-SEC-11 @T-SEC-021
  Scenario: Text is stored unchanged
    Given a title with a script tag and quotes
    When a seller posts it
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
    Then the tokens match the row for catalog

  @NF-ZT-03 @T-ZT-005
  Scenario: Endpoint allow-list
    Given a valid token for another endpoint group
    When it is used
    Then status is 403 E_FORBIDDEN

  @NF-ZT-03 @T-ZT-006
  Scenario: Moderation may only set status
    Given the moderation token
    When it tries to change text, price or owner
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
    Given identity answers with a body that fails its schema
    When the catalog reads it
    Then it returns unavailable

  @NF-ZT-05 @T-ZT-010
  Scenario: Bad body keeps item held
    Given a scorer answer that fails its schema
    When a seller creates a listing
    Then the item is held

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
    Given the catalog source
    When every file is read
    Then no bypass flag is found

  @NF-FS-01 @T-FS-001
  Scenario: Other users see nothing
    Given held and blocked listings
    When other users read lists and details
    Then only published items are returned

  @NF-FS-01 @T-FS-002
  Scenario: Owner sees status
    Given an owner with listings in three statuses
    When the owner lists them
    Then all are returned with status words

  @NF-FS-02 @T-FS-003
  Scenario: Timeout is honoured
    Given a service that does not answer
    When the catalog calls it
    Then it fails after 2000 ms

  @NF-FS-02 @T-FS-004
  Scenario: Identity timeout
    Given identity does not answer
    When the catalog resolves a session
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
    Given the catalog source
    When imports are read
    Then no layer imports upwards

  @NF-COD-01 @T-COD-002
  Scenario: Fakes pass the same suite
    Given the memory fake and PostgreSQL
    When the same store suite runs
    Then both pass

  @NF-COD-03 @T-COD-004
  Scenario: Nothing written on invalid input
    Given invalid listing bodies
    When they are posted
    Then the row count is unchanged

  @F-CAT-09 @T-CAT-025
  Scenario: Allow publishes
    Given a fake trust that allows
    When a seller creates a listing
    Then status is published

  @F-CAT-09 @T-CAT-026
  Scenario: Flag holds and queues
    Given a fake trust that flags
    When a seller creates a listing
    Then status is held and one queue item was sent

  @F-CAT-09 @T-CAT-027
  Scenario: Trust down holds
    Given a trust that refuses connections
    When a seller creates a listing
    Then status is held and the listing is not in search

  @F-CAT-09 @T-CAT-028
  Scenario: Slow trust holds
    Given a trust that answers after 2500 ms
    When a seller creates a listing
    Then status is held after 2000 ms

  @F-CAT-09 @T-CAT-029
  Scenario: Invalid trust response holds
    Given a trust that returns a body failing the schema
    When a seller creates a listing
    Then status is held

  @F-CAT-09 @T-CAT-030
  Scenario: Moderation down keeps held and retries
    Given trust flags and moderation is down
    When 60 seconds pass on a fake clock
    Then the item is sent again and the listing stays held
