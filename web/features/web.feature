# Scenarios for Part 1, web shell. Source: .kiro/specs/part-1-platform/design.md section 3.2 (batch 1.3).
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs).

Feature: Web shell, shared UI, state and the MarketplaceClient

  @F-WEB-01 @T-WEB-001
  Scenario: Banner on every page
    Given the shell is rendered
    When any page renders
    Then the banner text is present

  @F-WEB-01 @T-WEB-002
  Scenario: Skip link is first
    Given a page is open
    When the Tab key is pressed once
    Then the skip link has focus

  @F-WEB-01 @T-WEB-003
  Scenario: 320 px has no sideways scroll
    Given the viewport is 320 px wide
    When the home page loads
    Then the document width equals the viewport width

  @F-WEB-09 @T-WEB-021
  Scenario: Store holds only shared UI state
    Given the Zustand store module
    When its keys are listed
    Then only the cart lines and the signed-in role are present

  @F-WEB-09 @T-WEB-022
  Scenario: Query keys per resource
    Given the query key factory
    When keys are built for two resources
    Then the keys differ and are stable

  @F-WEB-20 @T-WEB-046
  Scenario: Tokens never reach the browser
    Given the built web app
    When the client bundle and page output are scanned for token values
    Then none are found

  @F-WEB-20 @T-WEB-047
  Scenario: Invalid upstream body
    Given a client with a body that fails its schema
    When the call returns
    Then the result is unavailable

  @NF-A11Y-02 @T-A11Y-003
  Scenario: Tab order
    Given the home page
    When the Tab key is pressed through the page
    Then focus follows the visual order and each stop shows a ring

  @NF-A11Y-02 @T-A11Y-004
  Scenario: Target size
    Given the pages
    When the sizes of controls are measured
    Then each is at least 44 by 44 px

  @NF-A11Y-03 @T-A11Y-005
  Scenario: One live region
    Given a page
    When the live regions are counted
    Then exactly one polite region exists

  @NF-A11Y-03 @T-A11Y-006
  Scenario: Decision words
    Given allow, flag and block chips
    When they are rendered
    Then each shows a word

  @NF-A11Y-04 @T-A11Y-007
  Scenario: Three widths
    Given each page
    When it loads at the three widths
    Then there is no horizontal scroll

  @NF-SEC-06 @T-SEC-011
  Scenario: Foreign origin is refused
    Given a signed-in session
    When a POST arrives with Origin set to another site
    Then status is 403 E_ORIGIN

  @NF-SEC-06 @T-SEC-012
  Scenario: Missing origin is refused
    Given a signed-in session
    When a POST arrives without Origin
    Then status is 403 E_ORIGIN

  @NF-SEC-08 @T-SEC-014
  Scenario: Web headers
    Given the web app is running
    When the home page is requested
    Then the headers are present

  @NF-SEC-08 @T-SEC-015
  Scenario: Service headers
    Given a service is running
    When an endpoint is requested
    Then nosniff and no-store are present and X-Powered-By is absent

  @NF-ST-01 @T-ST-001
  Scenario: Ownership table is covered
    Given the state table
    When each row is matched with a module
    Then each module exists

  @NF-ZT-08 @T-ZT-016
  Scenario: Bad URL parameter
    Given a page param that is not a UUID
    When the page loads
    Then the not-found page is shown

  @NF-ZT-08 @T-ZT-017
  Scenario: Bad storage is dropped
    Given invalid stored data
    When it is loaded
    Then it is discarded

  @NF-ZT-09 @T-ZT-018
  Scenario: No fetch in components
    Given the component folders
    When a script searches for fetch calls
    Then none are found

  @NF-ZT-10 @T-ZT-019
  Scenario: Import boundary check
    Given the web source
    When a script checks imports between features
    Then all go through index.ts

  @NF-A11Y-06 @T-A11Y-009
  Scenario: No clickable div
    Given a fixture with an onClick handler on a div
    When the lint check runs
    Then it fails

  @NF-A11Y-06 @T-A11Y-010
  Scenario: Actions are buttons and navigation is links
    Given the header and a listing card
    When a test queries them by role
    Then the actions are found as buttons and the navigation as links

  @NF-A11Y-07 @T-A11Y-011
  Scenario: Test ids and selectors are refused
    Given a fixture component test using getByTestId and querySelector
    When the test check runs
    Then it fails for each

  @NF-CLI-01 @T-CLI-001
  Scenario: Fake passes the contract suite
    Given the contract suite for the MarketplaceClient interface
    When it runs against the fake
    Then every case passes

  @NF-CLI-01 @T-CLI-002
  Scenario: Second implementation replaces the first
    Given a component test that passes with the fake
    When a second implementation of the interface is used instead
    Then the same assertions pass without a change in the component

  @NF-A11Y-03 @T-A11Y-013
  Scenario: Every input has a label
    Given the sign-in and sell forms
    When a test queries each input by its label
    Then each is found and its error is linked

# Part 2, batch 2.3. Source: .kiro/specs/part-2-identity/design.md section 3.2 (K-2.3.1).

  @F-WEB-02 @T-WEB-004
  Scenario: Sign up flow
    Given no account exists
    When a visitor completes the sign-up form
    Then the header shows the name

  @F-WEB-02 @T-WEB-005
  Scenario: Field errors are linked
    Given an invalid email
    When the form is submitted
    Then the message is tied to the field with aria-describedby

  @F-WEB-02 @T-WEB-006
  Scenario: Wrong password message
    Given an account exists
    When a wrong password is submitted
    Then the page shows the generic message and no cookie is set

# Part 3, batch 3.3. Source: .kiro/specs/part-3-catalog/design.md section 3.2 (K-3.3.1).

  @F-WEB-03 @T-WEB-007
  Scenario: Home shows cards
    Given the seed has run
    When a visitor opens the home page
    Then 8 cards and 4 categories are shown

  @F-WEB-03 @T-WEB-008
  Scenario: Category page
    Given the seed has run
    When a visitor opens a category
    Then only that category's listings are shown

  @F-WEB-03 @T-WEB-009
  Scenario: Catalog error state
    Given a failing catalog client
    When the home page renders
    Then the error state with retry is shown

  @F-WEB-04 @T-WEB-010
  Scenario: Filters apply
    Given the seed has run
    When a visitor filters by category and price
    Then the list and the count update

  @F-WEB-04 @T-WEB-011
  Scenario: Empty results
    Given no matching listing
    When the page renders
    Then the empty state is shown

  @F-WEB-04 @T-WEB-012
  Scenario: Filters work by keyboard
    Given the search page is open
    When the user tabs through controls and submits
    Then the results update and focus returns to the results heading

  @F-WEB-05 @T-WEB-013
  Scenario: Product page content
    Given a published listing
    When a visitor opens it
    Then picture, price, seller and description are shown

  @F-WEB-05 @T-WEB-014
  Scenario: Hidden listing gives not found
    Given a held listing
    When another user opens it
    Then the not-found page is shown

  @F-WEB-05 @T-WEB-015
  Scenario: Description is plain text
    Given a description with an HTML tag
    When the page renders
    Then the tag is shown as text

  @F-WEB-06 @T-WEB-016
  Scenario: Profile lists items
    Given a seeded seller
    When a visitor opens the profile
    Then the seller's listings are shown

  @F-WEB-07 @T-WEB-017
  Scenario: Seller creates a listing
    Given a signed-in seller
    When the form is completed
    Then the listing appears under the dashboard with a status

  @F-WEB-07 @T-WEB-018
  Scenario: Buyer sees the offer
    Given a signed-in buyer
    When the buyer opens the sell page
    Then the Become a seller action is shown

  @F-WEB-07 @T-WEB-019
  Scenario: Picture picker by keyboard
    Given the picker is rendered
    When arrow keys and Enter are used
    Then one picture is selected

  @F-WEB-08 @T-WEB-020
  Scenario: Dashboard lists all statuses
    Given a seller with a published and a held listing
    When the seller opens the dashboard
    Then both are listed with status text

  @F-WEB-21 @T-WEB-048
  Scenario: Twelve pictures exist
    Given the pictures folder
    When the files are counted
    Then there are 12 SVG files each under 4096 bytes

  @F-WEB-21 @T-WEB-049
  Scenario: Alt text is shown
    Given a card with a picture key
    When the card renders
    Then the img has the catalog alt text

  @F-WEB-21 @T-WEB-050
  Scenario: No raster files
    Given the web public folder
    When its file types are listed
    Then only SVG pictures are present

# Part 4, batch 4.3. Source: .kiro/specs/part-4-orders/design.md section 3.2 (K-4.3.1).
  @F-WEB-13 @T-WEB-031
  Scenario: Add to cart
    Given a product page
    When the user adds the product
    Then the header count shows 1

  @F-WEB-13 @T-WEB-032
  Scenario: Corrupt storage is discarded
    Given invalid JSON in local storage
    When the cart loads
    Then the cart is empty and no error page is shown

  @F-WEB-13 @T-WEB-033
  Scenario: Prices come from catalog
    Given a stored cart line with a price field
    When the cart loads
    Then the price field is ignored and the catalog price is shown

  @F-WEB-14 @T-WEB-034
  Scenario: Checkout completes
    Given a cart with one product
    When the buyer completes the address and demo payment
    Then the confirmation shows the number and status

  @F-WEB-14 @T-WEB-035
  Scenario: No card field exists
    Given the payment step is rendered
    When its inputs are listed
    Then no input accepts card data

  @F-WEB-15 @T-WEB-036
  Scenario: History lists orders
    Given a buyer with an order
    When the buyer opens history
    Then the order is shown

  @F-WEB-15 @T-WEB-037
  Scenario: Empty history
    Given no orders
    When the page renders
    Then the empty state is shown

  @F-WEB-16 @T-WEB-038
  Scenario: Seller order lines
    Given an order with a seller's listing
    When the seller opens the orders tab
    Then the line is shown

  @NF-ST-03 @T-ST-003
  Scenario: Count is derived
    Given a cart with two lines
    When the store is read
    Then no count field exists and the header shows 2

  @NF-ST-05 @T-ST-005
  Scenario: Single fetch
    Given a server-rendered page
    When the browser bundle is inspected
    Then it contains no query for that data

  @F-WEB-11 @T-WEB-026
  Scenario: Held shown as words
    Given a held listing
    When the dashboard renders
    Then the text Under review is present

  @F-WEB-11 @T-WEB-027
  Scenario: Polling stops on change
    Given a pending item and a fake clock
    When 5 seconds pass and the status becomes published
    Then polling stops

  @NF-ST-02 @T-ST-002
  Scenario: Server data is not in the store
    Given a listing loaded by a query
    When the store is read
    Then it holds no listing data

  @F-WEB-12 @T-WEB-028
  Scenario: Buyer messages a seller
    Given a signed-in buyer on a product page
    When the buyer sends a message
    Then the thread appears with a status

  @F-WEB-12 @T-WEB-029
  Scenario: Seller reads the inbox
    Given a published message
    When the seller opens the inbox
    Then the thread and message are shown as text

  @F-WEB-12 @T-WEB-030
  Scenario: Injection-like text is plain
    Given a message with prompt-like text
    When the thread renders
    Then the text is shown unchanged and nothing is executed

  @F-WEB-17 @T-WEB-039
  Scenario: Summary with count
    Given a product with 6 published reviews
    When a visitor opens it
    Then the page shows the share and the text of 6 reviews

  @F-WEB-17 @T-WEB-040
  Scenario: Few reviews note
    Given a summary with 3 reviews
    When the summary renders
    Then the few-reviews note is shown

  @F-WEB-17 @T-WEB-041
  Scenario: Model note is present
    Given a summary renders
    When its text is read
    Then the note about the model and no neutral class is present

  @F-WEB-18 @T-WEB-042
  Scenario: Eligible buyer sees the form
    Given a buyer with a confirmed order
    When the buyer opens the product
    Then the review form is shown

  @F-WEB-18 @T-WEB-043
  Scenario: Others see no form
    Given a buyer without an order
    When the buyer opens the product
    Then a short reason is shown instead of the form

  @F-WEB-18 @T-WEB-044
  Scenario: Stars by keyboard
    Given the star control
    When arrow keys are pressed
    Then the rating changes and is announced

  @F-WEB-19 @T-WEB-045
  Scenario: Trend table
    Given a seller with reviews
    When the seller opens the dashboard
    Then a table of 8 weeks is shown

  @F-WEB-10 @T-WEB-023
  Scenario: Moderator approves
    Given an open item
    When the moderator approves with a note
    Then the item leaves the open list

  @F-WEB-10 @T-WEB-024
  Scenario: Rejected change rolls back
    Given a client that rejects the decision
    When the moderator approves
    Then the row returns and an error is announced

  @F-WEB-10 @T-WEB-025
  Scenario: Buyer is forbidden
    Given a buyer session
    When the buyer opens the queue page
    Then the forbidden page is shown

  @NF-ST-04 @T-ST-004
  Scenario: Rollback announced
    Given a rejected edit
    When the response arrives
    Then the old value returns and the status region has the error

  @NF-ZT-11 @T-ZT-020
  Scenario: Direct call is refused
    Given a buyer session
    When the decision endpoint is called directly
    Then status is 403 E_FORBIDDEN

# Part 8, batch 8.5. Source: .kiro/specs/part-8-fraud/design.md section 3.2 (K-8.5.1).
  @F-WEB-22 @T-WEB-051
  Scenario: Buyer sees Under review
    Given a flagged order
    When the buyer opens history
    Then the status words Under review are shown and the order is not shown as Confirmed

  @F-WEB-22 @T-WEB-052
  Scenario: Moderator sees order summary
    Given an open order item
    When the moderator opens it
    Then total, item count and score are shown and no address
