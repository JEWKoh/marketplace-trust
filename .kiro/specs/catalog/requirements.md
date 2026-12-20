# Catalog: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

### F-CAT-01: Categories and home feed   (Part 2)

- R1. WHEN anyone asks for categories THE system SHALL return the 4 seeded categories with slug and name.
- R2. WHEN anyone asks for the home feed THE system SHALL return the 8 newest published, not archived listings.

Out of scope: nothing beyond what the lines above state.

### F-CAT-02: Search, filter and sort   (Part 2)

- R1. WHEN a visitor searches with text up to 80 characters THE system SHALL return published listings whose title or description contains the text, case-insensitive, 12 per page.
- R2. WHEN a category, a minimum price or a maximum price in cents is given THE system SHALL apply them together.
- R3. WHEN a sort is given THE system SHALL order by price ascending, price descending or newest, and return E_VALIDATION for any other value.
- R4. IF the text contains SQL or wildcard characters THEN THE system SHALL treat them as plain text.

Out of scope: nothing beyond what the lines above state.

### F-CAT-03: Listing detail   (Part 2)

- R1. WHEN anyone asks for a published listing THE system SHALL return picture key, price, title, description, category, seller id and seller display name.
- R2. WHEN a listing is pending, held or blocked THE system SHALL show it only to its owner, with its status and reason code.
- R3. IF a listing is not visible to the caller THEN THE system SHALL return E_NOT_FOUND.

Out of scope: nothing beyond what the lines above state.

### F-CAT-04: Create a listing   (Part 2)

- R1. WHEN a seller submits a valid listing THE system SHALL save it as pending, then set the status from the scorer, and return the final status.
- R2. IF the caller is not a seller THEN THE system SHALL refuse with E_FORBIDDEN.
- R3. IF a field is invalid, too long or the picture key is not built in THEN THE system SHALL refuse with E_VALIDATION before writing anything.

Out of scope: Photo upload (sellers choose one of the built-in pictures).

### F-CAT-05: Edit and archive own listings   (Part 2)

- R1. WHEN a seller edits own listing THE system SHALL set it back to pending and score it again.
- R2. WHEN a seller archives own listing THE system SHALL stop showing it in search and the feed.
- R3. IF the listing belongs to another seller THEN THE system SHALL return E_FORBIDDEN, or E_NOT_FOUND when the caller cannot see it.

Out of scope: nothing beyond what the lines above state.

### F-CAT-06: Seller listings   (Part 2)

- R1. WHEN anyone asks for a seller's listings THE system SHALL return that seller's published, not archived listings.
- R2. WHEN a seller asks for own listings THE system SHALL return all statuses with the reason code.

Out of scope: nothing beyond what the lines above state.

### F-CAT-07: Internal status and lookup endpoints   (Part 2)

- R1. WHEN moderation asks to set a listing to published or blocked THE system SHALL apply the change if the transition is allowed and answer success again for the same request.
- R2. IF the caller is not moderation THEN THE system SHALL return E_FORBIDDEN on the status endpoint.
- R3. WHEN community or orders ask for a listing by id THE system SHALL return id, seller id, title, price, status and picture key.

Out of scope: nothing beyond what the lines above state.

### F-CAT-08: Built-in pictures and seed data   (Part 2)

- R1. WHEN anyone asks for pictures THE system SHALL return the 12 built-in picture keys with alt text.
- R2. WHEN the seed script runs THE system SHALL create 4 categories and 12 published listings for the 4 seeded sellers, and a second run SHALL change nothing.
- R3. IF the seed script cannot read the seed variables THEN THE system SHALL stop with a clear message and write nothing.

Out of scope: nothing beyond what the lines above state.

### F-CAT-09: Catalog decision handling and fail-safe   (Part 4)

- R1. WHEN trust returns allow THE system SHALL set the listing to published.
- R2. WHEN trust returns flag THE system SHALL set held and send a queue item to moderation, and WHEN it returns block THE system SHALL set blocked and send a queue item.
- R3. IF trust is down, slower than 2000 ms or returns an invalid response THEN THE system SHALL leave the listing held, never published.
- R4. IF moderation is down WHEN a queue item is due THEN THE system SHALL keep the listing held and retry every 60 seconds.
- R5. WHILE a listing is pending, held or blocked THE system SHALL NOT return it to any user except its owner and moderation.

Out of scope: nothing beyond what the lines above state.
