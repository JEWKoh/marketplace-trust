# Orders: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

### F-ORD-01: Place an order   (Part 5)

- R1. WHEN a signed-in buyer posts 1 to 10 lines (quantity 1 to 10 each) and a valid address THE system SHALL read each price from catalog, compute the total on the server, save the order as pending, set its status and return it.
- R2. IF a listing is not published or is the buyer's own THEN THE system SHALL return E_VALIDATION or E_FORBIDDEN respectively and save nothing.
- R3. IF the body contains a total or price THEN THE system SHALL return E_VALIDATION, because the server decides money.

Out of scope: nothing beyond what the lines above state.

### F-ORD-02: Fake payment takes no card data   (Part 5)

- R1. THE payment step SHALL accept only method demo and SHALL return E_VALIDATION for any other field, including names that start with card, or any value that has 13 to 19 consecutive digits.
- R2. THE order SHALL store no payment data.

Out of scope: nothing beyond what the lines above state.

### F-ORD-03: Order history and detail   (Part 5)

- R1. WHEN a buyer asks for own orders THE system SHALL return them newest first, 20 per page, with lines, total and status.
- R2. IF a buyer asks for another buyer's order THEN THE system SHALL return E_NOT_FOUND.

Out of scope: nothing beyond what the lines above state.

### F-ORD-04: Seller order view   (Part 5)

- R1. WHEN a seller asks for orders THE system SHALL return only the lines for that seller's listings, with buyer display name and status, and no address.
- R2. IF the caller is not a seller THEN THE system SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### F-ORD-05: Eligibility check for reviews   (Part 5)

- R1. WHEN community asks whether a buyer may review a listing THE system SHALL answer true only if the buyer has a confirmed order with that listing.
- R2. IF another service asks THEN THE system SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### F-ORD-07: Internal status endpoint and seed   (Part 5)

- R1. WHEN moderation asks to set an order to published or blocked THE system SHALL apply the change if allowed and answer success again for a repeat.
- R2. WHEN the seed script runs THE system SHALL create 6 confirmed orders for the seeded buyers, and a second run SHALL change nothing.

Out of scope: nothing beyond what the lines above state.

### F-ORD-06: Order decision handling and fail-safe   (Part 6)

- R1. WHEN trust returns allow THE system SHALL confirm the order (status published), flag SHALL hold it and queue it, and block SHALL block it and queue it.
- R2. IF trust is down, slower than 2000 ms or invalid THEN THE system SHALL keep the order held.
- R3. IF moderation is down THEN THE system SHALL keep the order held and retry every 60 seconds.
- R4. WHILE an order is not published THE system SHALL show the buyer the text Under review and SHALL NOT count it as a confirmed order.

Out of scope: nothing beyond what the lines above state.
