# Part 3: Catalog with browse, search and product pages: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 3: Catalog with browse, search and product pages.

Needs: Parts 1 and 2 (identity resolves sessions)

When a service it calls is down: Public reads of published listings need no session and keep working. An endpoint that needs a session returns E_UPSTREAM when identity is down. Trust does not exist yet: a PublishAllScorer allows everything (D-25), and Part 5 deletes it.

### F-CAT-01: Categories and home feed   (Part 3)

- R1. WHEN anyone asks for categories THE system SHALL return the 4 seeded categories with slug and name.
- R2. WHEN anyone asks for the home feed THE system SHALL return the 8 newest published, not archived listings.

Out of scope: nothing beyond what the lines above state.

### F-CAT-02: Search, filter and sort   (Part 3)

- R1. WHEN a visitor searches with text up to 80 characters THE system SHALL return published listings whose title or description contains the text, case-insensitive, 12 per page.
- R2. WHEN a category, a minimum price or a maximum price in cents is given THE system SHALL apply them together.
- R3. WHEN a sort is given THE system SHALL order by price ascending, price descending or newest, and return E_VALIDATION for any other value.
- R4. IF the text contains SQL or wildcard characters THEN THE system SHALL treat them as plain text.

Out of scope: nothing beyond what the lines above state.

### F-CAT-03: Listing detail   (Part 3)

- R1. WHEN anyone asks for a published listing THE system SHALL return picture key, price, title, description, category, seller id and seller display name.
- R2. WHEN a listing is pending, held or blocked THE system SHALL show it only to its owner, with its status and reason code.
- R3. IF a listing is not visible to the caller THEN THE system SHALL return E_NOT_FOUND. An archived listing is visible to its owner only (D-56).

Out of scope: nothing beyond what the lines above state.

### F-CAT-04: Create a listing   (Part 3)

- R1. WHEN a seller submits a valid listing THE system SHALL save it as pending, then set the status from the scorer, and return the final status.
- R2. IF the caller is not a seller THEN THE system SHALL refuse with E_FORBIDDEN.
- R3. IF a field is invalid, too long or the picture key is not built in THEN THE system SHALL refuse with E_VALIDATION before writing anything.

Out of scope: Photo upload (sellers choose one of the built-in pictures).

### F-CAT-05: Edit and archive own listings   (Part 3)

- R1. WHEN a seller edits own listing THE system SHALL set it back to pending and score it again.
- R2. WHEN a seller archives own listing THE system SHALL stop showing it in search and the feed.
- R3. IF the listing belongs to another seller THEN THE system SHALL return E_FORBIDDEN, or E_NOT_FOUND when the caller cannot see it.

Out of scope: nothing beyond what the lines above state.

### F-CAT-06: Seller listings   (Part 3)

- R1. WHEN anyone asks for a seller's listings THE system SHALL return that seller's published, not archived listings.
- R2. WHEN a seller asks for own listings THE system SHALL return all statuses with the reason code.

Out of scope: nothing beyond what the lines above state.

### F-CAT-07: Internal status and lookup endpoints   (Part 3)

- R1. WHEN moderation asks to set a listing to published or blocked THE system SHALL apply the change if the transition is allowed and answer success again for the same request.
- R2. IF the caller is not moderation THEN THE system SHALL return E_FORBIDDEN on the status endpoint.
- R3. WHEN community or orders ask for a listing by id THE system SHALL return id, seller id, title, price, status and picture key.

Out of scope: nothing beyond what the lines above state.

### F-CAT-08: Built-in pictures and seed data   (Part 3)

- R1. WHEN anyone asks for pictures THE system SHALL return the 12 built-in picture keys with alt text.
- R2. WHEN the seed script runs THE system SHALL create 4 categories and 12 published listings for the 4 seeded sellers, and a second run SHALL change nothing.
- R3. IF the seed script cannot read the seed variables THEN THE system SHALL stop with a clear message and write nothing.

Out of scope: nothing beyond what the lines above state.

### F-WEB-03: Home and category pages   (Part 3)

- R1. WHEN the home page loads THE system SHALL show the category list and the 8 newest listings as cards with picture, title, price and seller.
- R2. WHEN a category page loads THE system SHALL show that category's listings with breadcrumbs.
- R3. IF catalog is unreachable THEN THE system SHALL show the error state with a retry link.

Out of scope: nothing beyond what the lines above state.

### F-WEB-04: Search results   (Part 3)

- R1. WHEN a visitor searches THE system SHALL show results with category, price range and sort controls, the result count and 12 results per page.
- R2. WHEN there are no results THE system SHALL show the empty state with a suggestion.

Out of scope: nothing beyond what the lines above state.

### F-WEB-05: Product page   (Part 3)

- R1. WHEN a product page loads THE system SHALL show picture with alt text, price, title, seller link, description, rating summary placeholder text where reviews do not exist yet and an Add to cart button.
- R2. WHEN the listing is not visible THE system SHALL show the not-found page.

Out of scope: nothing beyond what the lines above state.

### F-WEB-06: Seller profile   (Part 3)

- R1. WHEN a seller profile loads THE system SHALL show the seller name and that seller's published listings.

Out of scope: nothing beyond what the lines above state.

### F-WEB-07: Sell page   (Part 3)

- R1. WHEN a seller opens the sell page THE system SHALL show the form with title, description, price, category and a picker for the 12 built-in pictures, and WHEN the form is valid THE system SHALL create the listing and show its status in words.
- R2. WHEN a buyer opens the sell page THE system SHALL offer Become a seller.

Out of scope: nothing beyond what the lines above state.

### F-WEB-08: Seller dashboard listings   (Part 3)

- R1. WHEN a seller opens the dashboard THE system SHALL list own listings with status and reason in words, and offer edit and archive.

Out of scope: nothing beyond what the lines above state.

### F-WEB-21: Built-in SVG pictures   (Part 3)

- R1. THE web service SHALL draw the 12 built-in pictures as original SVG files kept in the repository, each under 4096 bytes, with image optimisation turned off, and SHALL use no photos and no downloads.
- R2. EVERY picture SHALL have alt text from the catalog picture list.

Out of scope: nothing beyond what the lines above state.

### NF-ST-05: Server components fetch on the server   (Part 3)

- R1. DATA that a server component fetches SHALL NOT be fetched again in the browser; TanStack Query SHALL be used only where the user changes data in the browser or a page polls.

Out of scope: nothing beyond what the lines above state.
