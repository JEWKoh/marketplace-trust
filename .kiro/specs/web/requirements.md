# Web: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

### F-WEB-01: Page shell   (Part 1)

- R1. WHEN any page loads THE system SHALL show the banner Demo store: no real payments, sample data, a header with search, cart and account, a footer, breadcrumbs where UIUX.md lists them and a skip link.
- R2. WHEN the viewport is 320 px wide THE system SHALL show the header without horizontal scrolling.

Out of scope: nothing beyond what the lines above state.

### F-WEB-02: Sign in and sign up pages   (Part 1)

- R1. WHEN a visitor submits the sign-up form THE system SHALL call identity from the server and show errors next to the fields.
- R2. WHEN a user signs in THE system SHALL store only the session cookie set by identity and SHALL show the account name in the header.
- R3. IF identity refuses THEN THE system SHALL show the safe message, never a stack trace.

Out of scope: nothing beyond what the lines above state.

### F-WEB-09: State ownership in web   (Part 1)

- R1. THE web service SHALL follow the state ownership table in SPEC.md: server components fetch server data, TanStack Query serves browser-side server state, Zustand holds only the cart and the signed-in role, and useState holds local state.

Out of scope: nothing beyond what the lines above state.

### F-WEB-20: Server-side service calls   (Part 1)

- R1. THE web service SHALL call other services only from server code, forward the session cookie and the client IP, send the right token per service and never expose a token to the browser.
- R2. WHEN a service returns a body that fails its schema THE system SHALL treat it as unavailable.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-02: Keyboard, focus and target size   (Part 1)

- R1. EVERY control SHALL be reachable by keyboard with a visible focus ring, be at least 44 by 44 px and keep a logical focus order.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-03: Errors, status and decisions   (Part 1)

- R1. ERRORS SHALL be linked to fields, results SHALL be announced in one polite status region, and decisions SHALL be shown as words so that colour is never the only signal.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-04: Responsive widths   (Part 1)

- R1. EVERY page SHALL be usable at 320, 768 and 1280 px without horizontal scrolling.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-06: Origin check   (Part 1)

- R1. WHEN a browser sends a POST, PUT, PATCH or DELETE to web THE system SHALL require the Origin header to equal the configured web origin and SHALL return E_ORIGIN otherwise.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-08: Security headers   (Part 1)

- R1. THE web service SHALL send a Content-Security-Policy with default-src self and frame-ancestors none, X-Content-Type-Options nosniff and a Referrer-Policy, and THE JSON services SHALL send nosniff and Cache-Control no-store.

Out of scope: nothing beyond what the lines above state.

### NF-ST-01: One owner per piece of state   (Part 1)

- R1. EVERY piece of web state SHALL have one owner as set out in the ownership table in SPEC.md.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-08: Web treats input as untrusted   (Part 1)

- R1. THE web service SHALL validate API responses, local storage and URL parameters with zod at the point of entry and discard what fails.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-09: Components do not fetch   (Part 1)

- R1. UI components SHALL get data only from server components or hooks that use the service client modules, and SHALL NOT call fetch themselves.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-10: Feature folders import through index   (Part 1)

- R1. A web feature SHALL import another feature only through its index.ts.

Out of scope: nothing beyond what the lines above state.

### F-WEB-03: Home and category pages   (Part 2)

- R1. WHEN the home page loads THE system SHALL show the category list and the 8 newest listings as cards with picture, title, price and seller.
- R2. WHEN a category page loads THE system SHALL show that category's listings with breadcrumbs.
- R3. IF catalog is unreachable THEN THE system SHALL show the error state with a retry link.

Out of scope: nothing beyond what the lines above state.

### F-WEB-04: Search results   (Part 2)

- R1. WHEN a visitor searches THE system SHALL show results with category, price range and sort controls, the result count and 12 results per page.
- R2. WHEN there are no results THE system SHALL show the empty state with a suggestion.

Out of scope: nothing beyond what the lines above state.

### F-WEB-05: Product page   (Part 2)

- R1. WHEN a product page loads THE system SHALL show picture with alt text, price, title, seller link, description, rating summary placeholder text where reviews do not exist yet and an Add to cart button.
- R2. WHEN the listing is not visible THE system SHALL show the not-found page.

Out of scope: nothing beyond what the lines above state.

### F-WEB-06: Seller profile   (Part 2)

- R1. WHEN a seller profile loads THE system SHALL show the seller name and that seller's published listings.

Out of scope: nothing beyond what the lines above state.

### F-WEB-07: Sell page   (Part 2)

- R1. WHEN a seller opens the sell page THE system SHALL show the form with title, description, price, category and a picker for the 12 built-in pictures, and WHEN the form is valid THE system SHALL create the listing and show its status in words.
- R2. WHEN a buyer opens the sell page THE system SHALL offer Become a seller.

Out of scope: nothing beyond what the lines above state.

### F-WEB-08: Seller dashboard listings   (Part 2)

- R1. WHEN a seller opens the dashboard THE system SHALL list own listings with status and reason in words, and offer edit and archive.

Out of scope: nothing beyond what the lines above state.

### F-WEB-21: Built-in SVG pictures   (Part 2)

- R1. THE web service SHALL draw the 12 built-in pictures as original SVG files kept in the repository, each under 4096 bytes, with image optimisation turned off, and SHALL use no photos and no downloads.
- R2. EVERY picture SHALL have alt text from the catalog picture list.

Out of scope: nothing beyond what the lines above state.

### NF-ST-05: Server components fetch on the server   (Part 2)

- R1. DATA that a server component fetches SHALL NOT be fetched again in the browser; TanStack Query SHALL be used only where the user changes data in the browser or a page polls.

Out of scope: nothing beyond what the lines above state.

### F-WEB-10: Moderator queue page   (Part 4)

- R1. WHEN a moderator opens the queue THE system SHALL list open items with decision labels in words, priority, reason and the text as plain text.
- R2. WHEN a moderator decides THE system SHALL update the row at once, and IF the service rejects the change THE system SHALL restore the row and show an error.
- R3. IF a non-moderator opens the page THEN THE system SHALL show the forbidden page.

Out of scope: nothing beyond what the lines above state.

### F-WEB-11: Status words for held and blocked items   (Part 4)

- R1. WHEN an owner sees a listing, message, review or order that is held or blocked THE system SHALL show the words Under review or Not published with a short reason, and colour SHALL NOT be the only signal.
- R2. WHILE an owned item is pending THE system SHALL refetch its status every 5 seconds and stop when the status changes.

Out of scope: nothing beyond what the lines above state.

### NF-ST-02: No copies of server data   (Part 4)

- R1. THE web service SHALL NOT copy server data into Zustand or useState, except form drafts.

Out of scope: nothing beyond what the lines above state.

### NF-ST-04: Optimistic edits roll back   (Part 4)

- R1. WHEN a browser-side edit is rejected THE web service SHALL restore the previous value and announce the error.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-11: UI checks are convenience only   (Part 4)

- R1. EVERY rule that the UI shows, such as a disabled Decide button, SHALL also be enforced by the service.

Out of scope: nothing beyond what the lines above state.

### F-WEB-12: Inbox and message seller   (Part 5)

- R1. WHEN a user opens a product page THE system SHALL offer Message seller, and WHEN submitted THE system SHALL show the status of the message in words.
- R2. WHEN a user opens the inbox THE system SHALL list threads and show messages as plain text.

Out of scope: nothing beyond what the lines above state.

### F-WEB-13: Cart   (Part 5)

- R1. WHEN a user adds a product THE system SHALL store only listing id and quantity in the browser, validate the stored value with zod on load, and show the cart count computed from the lines.
- R2. WHEN stored cart data is invalid THE system SHALL discard it and show an empty cart.

Out of scope: nothing beyond what the lines above state.

### F-WEB-14: Checkout and confirmation   (Part 5)

- R1. WHEN a buyer checks out THE system SHALL show the address form and a payment step that says Demo payment, no card needed and has no card input.
- R2. WHEN the order is created THE system SHALL show the confirmation with the order number and status in words.

Out of scope: nothing beyond what the lines above state.

### F-WEB-15: Order history page   (Part 5)

- R1. WHEN a buyer opens order history THE system SHALL list own orders with status in words, and an empty state when there are none.

Out of scope: nothing beyond what the lines above state.

### F-WEB-16: Seller dashboard orders   (Part 5)

- R1. WHEN a seller opens the dashboard orders tab THE system SHALL list the lines for own listings with status in words.

Out of scope: nothing beyond what the lines above state.

### NF-ST-03: Compute, do not store   (Part 5)

- R1. THE web service SHALL NOT store what can be computed, such as the cart count or the cart total.

Out of scope: nothing beyond what the lines above state.

### F-WEB-17: Reviews and sentiment on pages   (Part 5)

- R1. WHEN a product or seller page loads THE system SHALL show the review list, the sentiment summary as Share positive with the number of reviews, and a note when there are fewer than 5 reviews.
- R2. WHEN a review has label mixed THE system SHALL show the word Mixed, and THE system SHALL NOT hide any published review.
- R3. THE page SHALL say that the label comes from a model without a neutral class.

Out of scope: nothing beyond what the lines above state.

### F-WEB-18: Write a review   (Part 5)

- R1. WHEN a buyer with a confirmed order opens a product THE system SHALL show the review form with a star control, and for other users THE system SHALL show a short reason instead.
- R2. WHEN the review is saved THE system SHALL show its status in words.

Out of scope: nothing beyond what the lines above state.

### F-WEB-19: Seller sentiment trend   (Part 5)

- R1. WHEN a seller opens the dashboard THE system SHALL show a text table and a simple chart of the last 8 weeks of positive share, with the review count per week.

Out of scope: nothing beyond what the lines above state.

### F-WEB-22: Held orders and order items on web   (Part 6)

- R1. WHEN an order is held or blocked THE system SHALL show the buyer Under review or Not confirmed in words, and WHEN a moderator opens an order item THE system SHALL show a text summary with total, item count and fraud score, and no address.

Out of scope: nothing beyond what the lines above state.
