# Scenarios for Part 6 batches 6.2 and 6.4, community messages and product reviews. Source: .kiro/specs/part-6-community/design.md sections 3.2 and 4.1.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs rules).
# The F-COM-01 to F-COM-03 and F-COM-10 scenarios come first. The reviews and sentiment scenarios (F-COM-04 to
# F-COM-09, F-COM-11) were added in batch 6.4. T-SEC-006 is an API test here because Playwright cannot run in the
# sandbox (DECISIONS.md D-54). T-COM-009 to T-COM-013 run on the fakes. The PostgreSQL-only tests are in
# community/tests/integration/database.test.ts and run in GitHub Actions only.

Feature: Community service, messages, inbox, reviews, sentiment and internal status

  @F-COM-01 @T-COM-001
  Scenario: Buyer sends a message
    Given a published listing and a signed-in buyer
    When the buyer sends a message
    Then status is 201 and the message has a status

  @F-COM-01 @T-COM-002
  Scenario: Seller cannot start a thread
    Given a signed-in seller
    When the seller posts a first message on own listing
    Then status is 403 E_FORBIDDEN

  @F-COM-01 @T-COM-003
  Scenario: Eleventh message is limited
    Given ten messages from one user in 60 seconds
    When an eleventh is sent
    Then status is 429 E_RATE_LIMIT

  @F-COM-01 @T-COM-004
  Scenario: Unknown listing
    Given no such listing
    When a message is sent
    Then status is 404 E_NOT_FOUND

  @F-COM-01 @T-COM-005
  Scenario: Over-long message
    Given any state
    When 1001 characters are posted
    Then status is 400 E_VALIDATION

  @F-COM-02 @T-COM-006
  Scenario: Recipient sees published only
    Given one published and one held message from a buyer
    When the seller reads the thread
    Then only the published one is returned

  @F-COM-02 @T-COM-007
  Scenario: Sender sees own held message
    Given a held message
    When its sender reads the thread
    Then the message is shown with status held

  @F-COM-02 @T-COM-008
  Scenario: Stranger gets not found
    Given a thread between two users
    When a third user reads it
    Then status is 404 E_NOT_FOUND

  @F-COM-03 @T-COM-009
  Scenario: Allow publishes a message
    Given a fake trust that allows
    When a message is sent
    Then status is published

  @F-COM-03 @T-COM-010
  Scenario: Flag holds a message
    Given a fake trust that flags
    When a message is sent
    Then status is held and one queue item was sent

  @F-COM-03 @T-COM-011
  Scenario: Trust down holds a message
    Given a trust that refuses connections
    When a message is sent
    Then status is held and the recipient sees nothing

  @F-COM-03 @T-COM-012
  Scenario: Slow trust holds a message
    Given a trust that answers after 2500 ms
    When a message is sent
    Then status is held after 2000 ms

  @F-COM-03 @T-COM-013
  Scenario: Moderation down retries
    Given a flagged message and a moderation that is down
    When 60 seconds pass on a fake clock
    Then the item is resent and the message stays held

  @F-COM-10 @T-COM-032
  Scenario: Moderation sets a message
    Given a held message
    When the moderation token sets published
    Then the recipient sees it

  @F-COM-10 @T-COM-033
  Scenario: Other token refused
    Given a held message
    When the web token tries to set published
    Then status is 403 E_FORBIDDEN

  @F-COM-04 @T-COM-014
  Scenario: Eligible buyer reviews
    Given a buyer with a confirmed order
    When the buyer posts 4 stars and text
    Then status is 201 with a status

  @F-COM-04 @T-COM-015
  Scenario: No order no review
    Given a buyer without an order
    When the buyer posts a review
    Then status is 403 E_FORBIDDEN

  @F-COM-04 @T-COM-016
  Scenario: One review per listing
    Given a buyer who already reviewed
    When the buyer posts again
    Then status is 409 E_CONFLICT

  @F-COM-04 @T-COM-017
  Scenario: Orders unavailable refuses
    Given an orders service that is down
    When a review is posted
    Then status is 503 E_UPSTREAM and nothing is saved

  @F-COM-05 @T-COM-018
  Scenario: Only published reviews
    Given one published and one held review
    When a visitor lists reviews
    Then only the published one is returned

  @F-COM-05 @T-COM-019
  Scenario: Negative label stays visible
    Given a published review labelled negative
    When a visitor lists reviews
    Then the review is returned with label negative

  @F-COM-06 @T-COM-020
  Scenario: Summary numbers
    Given 6 published reviews with 5 positive and 1 negative
    When a visitor asks for the summary
    Then count is 6 and positive share is 5 of 6

  @F-COM-06 @T-COM-021
  Scenario: Few reviews note
    Given 3 published reviews
    When a visitor asks for the summary
    Then fewReviews is true

  @F-COM-06 @T-COM-022
  Scenario: Empty summary
    Given no reviews
    When a visitor asks for the summary
    Then counts are 0 and the share is absent

  @F-COM-07 @T-COM-023
  Scenario: Seller summary
    Given reviews on two listings of one seller
    When a visitor asks for the seller summary
    Then the counts cover both listings

  @F-COM-07 @T-COM-024
  Scenario: Trend has 8 weeks
    Given reviews in 3 of the last 8 weeks
    When the seller asks for the trend
    Then 8 entries are returned and empty weeks have count 0

  @F-COM-07 @T-COM-025
  Scenario: Trend is private
    Given a signed-in buyer
    When the buyer asks for a seller's trend
    Then status is 403 E_FORBIDDEN

  @F-COM-08 @T-COM-026
  Scenario: Disagreement queues at low priority
    Given a fake trust that returns allow with disagreement
    When a review is posted
    Then the review is published and a low-priority item was sent

  @F-COM-08 @T-COM-027
  Scenario: Rejection blocks the review
    Given a published review with a low-priority item
    When moderation sets blocked
    Then the review disappears from the list

  @F-COM-09 @T-COM-028
  Scenario: Flag holds a review
    Given a fake trust that flags
    When a review is posted
    Then status is held and one queue item was sent

  @F-COM-09 @T-COM-029
  Scenario: Trust down holds a review
    Given a trust that refuses connections
    When a review is posted
    Then status is held and the list does not show it

  @F-COM-09 @T-COM-030
  Scenario: Slow trust holds a review
    Given a trust that answers after 2500 ms
    When a review is posted
    Then status is held after 2000 ms

  @F-COM-09 @T-COM-031
  Scenario: Invalid trust body holds a review
    Given a trust body that fails the schema
    When a review is posted
    Then status is held

  @F-COM-11 @T-COM-034
  Scenario: Seed creates 8 reviews
    Given seeded sellers, buyers, listings and orders
    When the seed runs
    Then 8 reviews exist and one has a low-priority queue item

  @F-COM-11 @T-COM-035
  Scenario: Seed twice
    Given the seed has run
    When it runs again
    Then the count is still 8

  @NF-SEC-01 @T-SEC-001
  Scenario: Unknown field is rejected
    Given a body or query with an unknown field
    When it is sent to any endpoint
    Then status is 400 E_VALIDATION

  @NF-SEC-01 @T-SEC-002
  Scenario: Upstream body is validated
    Given identity or catalog answers with a malformed body
    When community reads it
    Then it returns unavailable

  @NF-SEC-02 @T-SEC-003
  Scenario: Injection strings are data
    Given text with SQL fragments in a message
    When a message is sent and read back
    Then it equals the input and no table changed

  @NF-SEC-02 @T-SEC-004
  Scenario: Static check for joined SQL
    Given the community source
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
    When it posts a message directly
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
    Given the community source
    When every file is read
    Then none builds or injects HTML

  @NF-SEC-11 @T-SEC-021
  Scenario: Text is stored unchanged
    Given a message with a script tag and quotes
    When a buyer sends it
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
    Then the tokens match the row for community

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
    When community reads it
    Then it returns unavailable

  @NF-ZT-05 @T-ZT-010
  Scenario: Bad body keeps item held
    Given a scorer answer that fails its schema
    When a buyer sends a message
    Then the message is held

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
    Given the community source
    When every file is read
    Then no bypass flag is found

  @NF-FS-01 @T-FS-001
  Scenario: Other users see nothing
    Given held and blocked messages
    When other users read lists and details
    Then nothing of them is returned

  @NF-FS-01 @T-FS-002
  Scenario: Owner sees status
    Given a buyer with messages in three statuses
    When the buyer reads the thread
    Then all are returned with status words

  @NF-FS-02 @T-FS-003
  Scenario: Timeout is honoured
    Given a service that does not answer
    When community calls it
    Then it fails after 2000 ms

  @NF-FS-02 @T-FS-004
  Scenario: Identity timeout
    Given identity does not answer
    When community resolves a session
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
    Given the community source
    When imports are read
    Then no layer imports upwards

  @NF-COD-01 @T-COD-002
  Scenario: Fakes pass the same suite
    Given the memory fake and PostgreSQL
    When the same store suite runs
    Then both pass

  @NF-COD-03 @T-COD-004
  Scenario: Nothing written on invalid input
    Given invalid message bodies
    When they are posted
    Then the row count is unchanged
