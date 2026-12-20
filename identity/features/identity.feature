# Scenarios for Part 2, identity service. Source: .kiro/specs/part-2-identity/design.md section 3.2.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs rules).
# The sign-in and sign-up page scenarios (F-WEB-02) belong to the web feature file of batch 2.3.

Feature: Identity service, accounts, sessions and roles

  @F-IDN-01 @T-IDN-001
  Scenario: Sign up creates a buyer
    Given no account exists for the email
    When the visitor posts valid sign-up data
    Then status is 201, role is buyer, a session cookie is set

  @F-IDN-01 @T-IDN-002
  Scenario: Duplicate email is refused
    Given an account exists for the email
    When the visitor signs up again with that email
    Then status is 409 with E_CONFLICT and the same message as other failures

  @F-IDN-01 @T-IDN-003
  Scenario: Short password is refused
    Given no account exists
    When the visitor posts an 11-character password
    Then status is 400 with E_VALIDATION and no row is written

  @F-IDN-02 @T-IDN-004
  Scenario: Sign in starts a session
    Given a buyer account exists
    When the user posts the correct credentials
    Then status is 200 and the session cookie is set

  @F-IDN-02 @T-IDN-005
  Scenario: Wrong password and unknown email look the same
    Given one account exists
    When a wrong password and an unknown email are tried
    Then both return 401 E_UNAUTHENTICATED with identical bodies apart from the request id

  @F-IDN-02 @T-IDN-006
  Scenario: Sign out ends the session
    Given a signed-in session
    When the user signs out and the old cookie is resolved
    Then resolve returns 401 E_UNAUTHENTICATED

  @F-IDN-03 @T-IDN-007
  Scenario: Valid cookie resolves
    Given a signed-in seller
    When the catalog token and the cookie are posted
    Then the response holds userId, role seller, displayName and createdAt

  @F-IDN-03 @T-IDN-008
  Scenario: Expired cookie is refused
    Given a session past its expiry
    When the cookie is posted
    Then status is 401 E_UNAUTHENTICATED

  @F-IDN-03 @T-IDN-009
  Scenario: Resolve needs a service token
    Given a valid cookie
    When the resolve endpoint is called without a token
    Then status is 401 E_SERVICE_AUTH

  @F-IDN-04 @T-IDN-010
  Scenario: Buyer becomes seller
    Given a signed-in buyer
    When the user posts to the seller endpoint
    Then role is seller on the next resolve

  @F-IDN-04 @T-IDN-011
  Scenario: Moderator cannot change role
    Given a signed-in moderator
    When the user posts to the seller endpoint
    Then status is 403 E_FORBIDDEN and the role stays moderator

  @F-IDN-04 @T-IDN-012
  Scenario: No endpoint creates a moderator
    Given a signed-in buyer
    When the user sends role moderator in a sign-up or profile body
    Then status is 400 E_VALIDATION because the field is unknown

  @F-IDN-05 @T-IDN-013
  Scenario: Public fields only
    Given a seller account
    When catalog asks for the user by id
    Then the body has id, displayName and role and no email or hash

  @F-IDN-05 @T-IDN-014
  Scenario: Unknown id
    Given no such user
    When community asks for a random id
    Then status is 404 E_NOT_FOUND

  @F-IDN-05 @T-IDN-015
  Scenario: Lookup by email is limited
    Given a seller account
    When the moderation token asks for lookup by email
    Then status is 403 E_FORBIDDEN

  @F-IDN-06 @T-IDN-016
  Scenario: Sixth sign-in in a minute is refused
    Given five sign-in attempts from one IP in 60 seconds
    When a sixth arrives
    Then status is 429 E_RATE_LIMIT with a Retry-After header

  @F-IDN-06 @T-IDN-017
  Scenario: Per-email limit holds across IPs
    Given ten failed sign-ins for one email from different IPs
    When an eleventh arrives
    Then status is 429 E_RATE_LIMIT

  @F-IDN-06 @T-IDN-018
  Scenario: Limit resets after the window
    Given a limiter at its maximum
    When the fake clock moves 60 seconds forward
    Then the next attempt is allowed

  @F-IDN-07 @T-IDN-019
  Scenario: Seed creates 7 accounts
    Given an empty identity schema and SEED_PASSWORD set
    When the seed runs
    Then 2 buyers, 4 sellers and 1 moderator exist

  @F-IDN-07 @T-IDN-020
  Scenario: Seed twice
    Given the seed has run
    When it runs again
    Then the account count is still 7

  @NF-SEC-07 @T-SEC-013
  Scenario: Cookie attributes
    Given a sign-in
    When the Set-Cookie header is read
    Then it has HttpOnly, Secure, SameSite=Lax and a 7 day lifetime

  @NF-SEC-12 @T-SEC-022
  Scenario: Missing variable
    Given SEED_PASSWORD is unset
    When the identity seed runs
    Then it exits with code 1 and creates nothing

  @NF-SEC-12 @T-SEC-023
  Scenario: Password is not printed
    Given SEED_PASSWORD is set
    When the identity seed runs
    Then the output does not contain the value
