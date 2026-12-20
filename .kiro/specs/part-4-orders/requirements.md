# Part 4: Orders with cart and fake checkout: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 4: Orders with cart and fake checkout.

Needs: Parts 1 to 3 (identity for sessions, catalog for prices and sellers)

When a service it calls is down: If catalog is down, checkout returns E_UPSTREAM and saves no order, because prices must be read before saving. If identity is down, order pages return E_UPSTREAM. Order history of a signed-in buyer needs identity only. Trust does not exist yet: orders use a PublishAllScorer until Part 8 (D-25, reason in 'Order of Parts').

### F-ORD-01: Place an order   (Part 4)

- R1. WHEN a signed-in buyer posts 1 to 10 lines (quantity 1 to 10 each) and a valid address THE system SHALL read each price from catalog, compute the total on the server, save the order as pending, set its status and return it.
- R2. IF a listing is not published or is the buyer's own THEN THE system SHALL return E_VALIDATION or E_FORBIDDEN respectively and save nothing.
- R3. IF the body contains a total or price THEN THE system SHALL return E_VALIDATION, because the server decides money.

Out of scope: nothing beyond what the lines above state.

### F-ORD-02: Fake payment takes no card data   (Part 4)

- R1. THE payment step SHALL accept only method demo and SHALL return E_VALIDATION for any other field, including names that start with card, or any value that has 13 to 19 consecutive digits.
- R2. THE order SHALL store no payment data.

Out of scope: nothing beyond what the lines above state.

### F-ORD-03: Order history and detail   (Part 4)

- R1. WHEN a buyer asks for own orders THE system SHALL return them newest first, 20 per page, with lines, total and status.
- R2. IF a buyer asks for another buyer's order THEN THE system SHALL return E_NOT_FOUND.

Out of scope: nothing beyond what the lines above state.

### F-ORD-04: Seller order view   (Part 4)

- R1. WHEN a seller asks for orders THE system SHALL return only the lines for that seller's listings, with buyer display name and status, and no address.
- R2. IF the caller is not a seller THEN THE system SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### F-ORD-05: Eligibility check for reviews   (Part 4)

- R1. WHEN community asks whether a buyer may review a listing THE system SHALL answer true only if the buyer has a confirmed order with that listing.
- R2. IF another service asks THEN THE system SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### F-ORD-07: Internal status endpoint and seed   (Part 4)

- R1. WHEN moderation asks to set an order to published or blocked THE system SHALL apply the change if allowed and answer success again for a repeat.
- R2. WHEN the seed script runs THE system SHALL create 6 confirmed orders for the seeded buyers, and a second run SHALL change nothing.

Out of scope: nothing beyond what the lines above state.

### F-WEB-13: Cart   (Part 4)

- R1. WHEN a user adds a product THE system SHALL store only listing id and quantity in the browser, validate the stored value with zod on load, and show the cart count computed from the lines.
- R2. WHEN stored cart data is invalid THE system SHALL discard it and show an empty cart.

Out of scope: nothing beyond what the lines above state.

### F-WEB-14: Checkout and confirmation   (Part 4)

- R1. WHEN a buyer checks out THE system SHALL show the address form and a payment step that says Demo payment, no card needed and has no card input.
- R2. WHEN the order is created THE system SHALL show the confirmation with the order number and status in words.

Out of scope: nothing beyond what the lines above state.

### F-WEB-15: Order history page   (Part 4)

- R1. WHEN a buyer opens order history THE system SHALL list own orders with status in words, and an empty state when there are none.

Out of scope: nothing beyond what the lines above state.

### F-WEB-16: Seller dashboard orders   (Part 4)

- R1. WHEN a seller opens the dashboard orders tab THE system SHALL list the lines for own listings with status in words.

Out of scope: nothing beyond what the lines above state.

### NF-ST-03: Compute, do not store   (Part 4)

- R1. THE web service SHALL NOT store what can be computed, such as the cart count or the cart total.

Out of scope: nothing beyond what the lines above state.
