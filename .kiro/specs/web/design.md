# Web: design

Format: FRAMEWORK.md section 2.3 and the design-document pattern recorded in DECISIONS.md D-29 (scope, technical design, functional test specs, technical test specs, each row pointing to a task). Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Port 3000. Next.js App Router, TypeScript. It renders the pages, calls the other services over HTTP from server code, and keeps no database and no business rules. Every rule the pages show is enforced again by the service that owns the data.

It does not score text, compute prices or totals, decide roles or store anything except the session cookie set by identity and the cart (listing ids and quantities) in the browser.

Out of scope: dark theme, internationalisation, user-uploaded images, real payment forms.

## 2. Technical design

### 2.1 Pages

| Route | Page | Services called from the server | F-IDs |
|---|---|---|---|
| / | Home | catalog | F-WEB-03 |
| /c/{slug} | Category | catalog | F-WEB-03 |
| /search | Search results | catalog | F-WEB-04 |
| /p/{id} | Product detail | catalog, community, identity | F-WEB-05, F-WEB-12, F-WEB-17, F-WEB-18 |
| /s/{id} | Seller profile | catalog, community, identity | F-WEB-06, F-WEB-17 |
| /cart | Cart | catalog | F-WEB-13 |
| /checkout | Checkout | orders | F-WEB-14 |
| /orders | Order history | orders | F-WEB-15, F-WEB-22 |
| /orders/{id} | Order confirmation and detail | orders | F-WEB-14, F-WEB-22 |
| /sign-in, /sign-up | Account | identity | F-WEB-02 |
| /sell | Create listing | catalog, identity | F-WEB-07 |
| /dashboard | Seller dashboard (listings, orders, sentiment) | catalog, orders, community | F-WEB-08, F-WEB-16, F-WEB-19 |
| /inbox | Inbox and threads | community | F-WEB-12 |
| /moderation | Moderator queue | moderation | F-WEB-10, F-WEB-22 |

Pages are server components that fetch with the client modules in `src/server/clients/`. Browser-side changes (cart edits, moderator decisions, message send, review send, status polling) go through route handlers under `/api/` in web, which check the Origin header and then call the service. Browser components call those route handlers only through hooks in `src/hooks/`.

### 2.2 Folders

`src/app/` routes only. `src/features/<name>/` with an `index.ts` for each of: account, browse, product, cart, checkout, orders, sell, inbox, reviews, moderation. `src/server/clients/` one module per service, each with the zod contract schemas, the token variable and the 2000 ms timeout (1000 ms for identity). `src/hooks/` TanStack Query hooks. `src/store/` the Zustand store. `public/pictures/` the 12 SVG files. `proxy.ts` sets security headers and a CSP nonce only. It makes no authorisation decision (NF-SEC-03).

### 2.3 State ownership

| State | Example | Owner | Why |
|---|---|---|---|
| Source of truth | Listings, orders, messages, reviews, accounts | The owning service's own tables | One writer per fact |
| Server data shown on a page | Product, search results, seller profile | Server components (fetched on the server) | No browser copy needed (NF-ST-05) |
| Server state changed in the browser | Moderator queue, inbox, review status polling | TanStack Query | Caching, invalidation, optimistic edits |
| Shared UI state that outlives a page | Cart lines (listing id and quantity), signed-in role for the header | Zustand (persisted cart only) | Small, needed across pages |
| Local UI state | Text in an input, an open menu | `useState` | No sharing |
| Session | Session cookie | Identity, via the HttpOnly cookie | Browser code cannot read it |

Rules, each with a test (NF-ST-01 to NF-ST-05, F-WEB-09, F-WEB-11, F-WEB-13): never copy server data into Zustand or `useState` except a form draft; do not store what can be computed (cart count, cart total); edits are optimistic and roll back with an announced error when the service refuses; while an owned item is pending, refetch its status every 5 seconds and stop when it changes. TanStack Query is used only in client components that change data or poll.

### 2.4 Errors

Web returns the service error code and safe message to its own pages. It adds one code of its own: `E_ORIGIN` (403) when the Origin header on a state-changing request does not equal the web origin. A page never shows a stack trace, token or raw upstream body.

### 2.5 Trust boundaries

- Sends `web_to_identity`, `web_to_catalog`, `web_to_community`, `web_to_orders`, `web_to_moderation`. Receives no service token.
- Forwards the session cookie as `X-User-Cookie` and the client IP as `X-Client-Ip` on user actions.
- Validates every response with the contract schema. A failure is shown as the unavailable state.
- Token values are read from environment variables on the server only. No variable starts with `NEXT_PUBLIC_` for tokens (NF-ZT-07).
- Images: `images: { unoptimized: true }` in the Next.js configuration, so the image optimiser is not used (D-05).

## 3. Functional test specs

### 3.1 F table

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-WEB-01 | Page shell | web/features/web.feature | 1 |
| F-WEB-02 | Sign in and sign up pages | web/features/web.feature | 1 |
| F-WEB-09 | State ownership in web | web/features/web.feature | 1 |
| F-WEB-20 | Server-side service calls | web/features/web.feature | 1 |
| NF-A11Y-02 | Keyboard, focus and target size | web/features/web.feature | 1 |
| NF-A11Y-03 | Errors, status and decisions | web/features/web.feature | 1 |
| NF-A11Y-04 | Responsive widths | web/features/web.feature | 1 |
| NF-SEC-06 | Origin check | web/features/web.feature | 1 |
| NF-SEC-08 | Security headers | web/features/web.feature | 1 |
| NF-ST-01 | One owner per piece of state | web/features/web.feature | 1 |
| NF-ZT-08 | Web treats input as untrusted | web/features/web.feature | 1 |
| NF-ZT-09 | Components do not fetch | web/features/web.feature | 1 |
| NF-ZT-10 | Feature folders import through index | web/features/web.feature | 1 |
| F-WEB-03 | Home and category pages | web/features/web.feature | 2 |
| F-WEB-04 | Search results | web/features/web.feature | 2 |
| F-WEB-05 | Product page | web/features/web.feature | 2 |
| F-WEB-06 | Seller profile | web/features/web.feature | 2 |
| F-WEB-07 | Sell page | web/features/web.feature | 2 |
| F-WEB-08 | Seller dashboard listings | web/features/web.feature | 2 |
| F-WEB-21 | Built-in SVG pictures | web/features/web.feature | 2 |
| NF-ST-05 | Server components fetch on the server | web/features/web.feature | 2 |
| F-WEB-10 | Moderator queue page | web/features/web.feature | 4 |
| F-WEB-11 | Status words for held and blocked items | web/features/web.feature | 4 |
| NF-ST-02 | No copies of server data | web/features/web.feature | 4 |
| NF-ST-04 | Optimistic edits roll back | web/features/web.feature | 4 |
| NF-ZT-11 | UI checks are convenience only | web/features/web.feature | 4 |
| F-WEB-12 | Inbox and message seller | web/features/web.feature | 5 |
| F-WEB-13 | Cart | web/features/web.feature | 5 |
| F-WEB-14 | Checkout and confirmation | web/features/web.feature | 5 |
| F-WEB-15 | Order history page | web/features/web.feature | 5 |
| F-WEB-16 | Seller dashboard orders | web/features/web.feature | 5 |
| NF-ST-03 | Compute, do not store | web/features/web.feature | 5 |
| F-WEB-17 | Reviews and sentiment on pages | web/features/web.feature | 5 |
| F-WEB-18 | Write a review | web/features/web.feature | 5 |
| F-WEB-19 | Seller sentiment trend | web/features/web.feature | 5 |
| F-WEB-22 | Held orders and order items on web | web/features/web.feature | 6 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-WEB-01 | Banner on every page | the shell is rendered | any page renders | the banner text is present | K-1.4.2 |
| F-WEB-01 | Skip link is first | a page is open | the Tab key is pressed once | the skip link has focus | K-1.4.2 |
| F-WEB-01 | 320 px has no sideways scroll | the viewport is 320 px wide | the home page loads | the document width equals the viewport width | K-1.4.2 |
| F-WEB-02 | Sign up flow | no account exists | a visitor completes the sign-up form | the header shows the name | K-1.4.2 |
| F-WEB-02 | Field errors are linked | an invalid email | the form is submitted | the message is tied to the field with aria-describedby | K-1.4.2 |
| F-WEB-02 | Wrong password message | an account exists | a wrong password is submitted | the page shows the generic message and no cookie is set | K-1.4.2 |
| F-WEB-09 | Store holds only shared UI state | the Zustand store module | its keys are listed | only the cart lines and the signed-in role are present | K-1.4.2 |
| F-WEB-09 | Query keys per resource | the query key factory | keys are built for two resources | the keys differ and are stable | K-1.4.2 |
| F-WEB-20 | Tokens never reach the browser | the built web app | the client bundle and page output are scanned for token values | none are found | K-1.4.2 |
| F-WEB-20 | Invalid upstream body | a client with a body that fails its schema | the call returns | the result is unavailable | K-1.4.2 |
| NF-A11Y-02 | Tab order | the home page | the Tab key is pressed through the page | focus follows the visual order and each stop shows a ring | K-1.4.2 |
| NF-A11Y-02 | Target size | the pages | the sizes of controls are measured | each is at least 44 by 44 px | K-1.4.2 |
| NF-A11Y-03 | One live region | a page | the live regions are counted | exactly one polite region exists | K-1.4.2 |
| NF-A11Y-03 | Decision words | allow, flag and block chips | they are rendered | each shows a word | K-1.4.2 |
| NF-A11Y-04 | Three widths | each page | it loads at the three widths | there is no horizontal scroll | K-1.4.2 |
| NF-SEC-06 | Foreign origin is refused | a signed-in session | a POST arrives with Origin set to another site | status is 403 E_ORIGIN | K-1.4.2 |
| NF-SEC-06 | Missing origin is refused | a signed-in session | a POST arrives without Origin | status is 403 E_ORIGIN | K-1.4.2 |
| NF-SEC-08 | Web headers | the web app is running | the home page is requested | the headers are present | K-1.4.2 |
| NF-SEC-08 | Service headers | a service is running | an endpoint is requested | nosniff and no-store are present and X-Powered-By is absent | K-1.4.2 |
| NF-ST-01 | Ownership table is covered | the state table | each row is matched with a module | each module exists | K-1.4.2 |
| NF-ZT-08 | Bad URL parameter | a page param that is not a UUID | the page loads | the not-found page is shown | K-1.4.2 |
| NF-ZT-08 | Bad storage is dropped | invalid stored data | it is loaded | it is discarded | K-1.4.2 |
| NF-ZT-09 | No fetch in components | the component folders | a script searches for fetch calls | none are found | K-1.4.2 |
| NF-ZT-10 | Import boundary check | the web source | a script checks imports between features | all go through index.ts | K-1.4.2 |
| F-WEB-03 | Home shows cards | the seed has run | a visitor opens the home page | 8 cards and 4 categories are shown | K-2.2.2 |
| F-WEB-03 | Category page | the seed has run | a visitor opens a category | only that category's listings are shown | K-2.2.2 |
| F-WEB-03 | Catalog error state | a failing catalog client | the home page renders | the error state with retry is shown | K-2.2.2 |
| F-WEB-04 | Filters apply | the seed has run | a visitor filters by category and price | the list and the count update | K-2.2.2 |
| F-WEB-04 | Empty results | no matching listing | the page renders | the empty state is shown | K-2.2.2 |
| F-WEB-04 | Filters work by keyboard | the search page is open | the user tabs through controls and submits | the results update and focus returns to the results heading | K-2.2.2 |
| F-WEB-05 | Product page content | a published listing | a visitor opens it | picture, price, seller and description are shown | K-2.2.2 |
| F-WEB-05 | Hidden listing gives not found | a held listing | another user opens it | the not-found page is shown | K-2.2.2 |
| F-WEB-05 | Description is plain text | a description with an HTML tag | the page renders | the tag is shown as text | K-2.2.2 |
| F-WEB-06 | Profile lists items | a seeded seller | a visitor opens the profile | the seller's listings are shown | K-2.2.2 |
| F-WEB-07 | Seller creates a listing | a signed-in seller | the form is completed | the listing appears under the dashboard with a status | K-2.2.2 |
| F-WEB-07 | Buyer sees the offer | a signed-in buyer | the buyer opens the sell page | the Become a seller action is shown | K-2.2.2 |
| F-WEB-07 | Picture picker by keyboard | the picker is rendered | arrow keys and Enter are used | one picture is selected | K-2.2.2 |
| F-WEB-08 | Dashboard lists all statuses | a seller with a published and a held listing | the seller opens the dashboard | both are listed with status text | K-2.2.2 |
| F-WEB-21 | Twelve pictures exist | the pictures folder | the files are counted | there are 12 SVG files each under 4096 bytes | K-2.2.2 |
| F-WEB-21 | Alt text is shown | a card with a picture key | the card renders | the img has the catalog alt text | K-2.2.2 |
| F-WEB-21 | No raster files | the web public folder | its file types are listed | only SVG pictures are present | K-2.2.2 |
| NF-ST-05 | Single fetch | a server-rendered page | the browser bundle is inspected | it contains no query for that data | K-2.2.2 |
| F-WEB-10 | Moderator approves | an open item | the moderator approves with a note | the item leaves the open list | K-4.3.2 |
| F-WEB-10 | Rejected change rolls back | a client that rejects the decision | the moderator approves | the row returns and an error is announced | K-4.3.2 |
| F-WEB-10 | Buyer is forbidden | a buyer session | the buyer opens the queue page | the forbidden page is shown | K-4.3.2 |
| F-WEB-11 | Held shown as words | a held listing | the dashboard renders | the text Under review is present | K-4.3.2 |
| F-WEB-11 | Polling stops on change | a pending item and a fake clock | 5 seconds pass and the status becomes published | polling stops | K-4.3.2 |
| NF-ST-02 | Server data is not in the store | a listing loaded by a query | the store is read | it holds no listing data | K-4.3.2 |
| NF-ST-04 | Rollback announced | a rejected edit | the response arrives | the old value returns and the status region has the error | K-4.3.2 |
| NF-ZT-11 | Direct call is refused | a buyer session | the decision endpoint is called directly | status is 403 E_FORBIDDEN | K-4.3.2 |
| F-WEB-12 | Buyer messages a seller | a signed-in buyer on a product page | the buyer sends a message | the thread appears with a status | K-5.2.2 |
| F-WEB-12 | Seller reads the inbox | a published message | the seller opens the inbox | the thread and message are shown as text | K-5.2.2 |
| F-WEB-12 | Injection-like text is plain | a message with prompt-like text | the thread renders | the text is shown unchanged and nothing is executed | K-5.2.2 |
| F-WEB-13 | Add to cart | a product page | the user adds the product | the header count shows 1 | K-5.4.2 |
| F-WEB-13 | Corrupt storage is discarded | invalid JSON in local storage | the cart loads | the cart is empty and no error page is shown | K-5.4.2 |
| F-WEB-13 | Prices come from catalog | a stored cart line with a price field | the cart loads | the price field is ignored and the catalog price is shown | K-5.4.2 |
| F-WEB-14 | Checkout completes | a cart with one product | the buyer completes the address and demo payment | the confirmation shows the number and status | K-5.4.2 |
| F-WEB-14 | No card field exists | the payment step is rendered | its inputs are listed | no input accepts card data | K-5.4.2 |
| F-WEB-15 | History lists orders | a buyer with an order | the buyer opens history | the order is shown | K-5.4.2 |
| F-WEB-15 | Empty history | no orders | the page renders | the empty state is shown | K-5.4.2 |
| F-WEB-16 | Seller order lines | an order with a seller's listing | the seller opens the orders tab | the line is shown | K-5.4.2 |
| NF-ST-03 | Count is derived | a cart with two lines | the store is read | no count field exists and the header shows 2 | K-5.4.2 |
| F-WEB-17 | Summary with count | a product with 6 published reviews | a visitor opens it | the page shows the share and the text of 6 reviews | K-5.6.2 |
| F-WEB-17 | Few reviews note | a summary with 3 reviews | the summary renders | the few-reviews note is shown | K-5.6.2 |
| F-WEB-17 | Model note is present | a summary renders | its text is read | the note about the model and no neutral class is present | K-5.6.2 |
| F-WEB-18 | Eligible buyer sees the form | a buyer with a confirmed order | the buyer opens the product | the review form is shown | K-5.6.2 |
| F-WEB-18 | Others see no form | a buyer without an order | the buyer opens the product | a short reason is shown instead of the form | K-5.6.2 |
| F-WEB-18 | Stars by keyboard | the star control | arrow keys are pressed | the rating changes and is announced | K-5.6.2 |
| F-WEB-19 | Trend table | a seller with reviews | the seller opens the dashboard | a table of 8 weeks is shown | K-5.6.2 |
| F-WEB-22 | Buyer sees Under review | a flagged order | the buyer opens history | the status words Under review are shown | K-6.4.2 |
| F-WEB-22 | Moderator sees order summary | an open order item | the moderator opens it | total, item count and score are shown and no address | K-6.4.2 |

## 4. Technical test specs

| T-ID | F-ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|---|
| T-WEB-001 | F-WEB-01 | component | web component | Banner on every page | the banner text is present | K-1.4.1 |
| T-WEB-002 | F-WEB-01 | e2e | Playwright, web | Skip link is first | the skip link has focus | K-1.4.1 |
| T-WEB-003 | F-WEB-01 | e2e | Playwright, web | 320 px has no sideways scroll | the document width equals the viewport width | K-1.4.1 |
| T-WEB-004 | F-WEB-02 | e2e | Playwright, web | Sign up flow | the header shows the name | K-1.4.1 |
| T-WEB-005 | F-WEB-02 | component | web component | Field errors are linked | the message is tied to the field with aria-describedby | K-1.4.1 |
| T-WEB-006 | F-WEB-02 | e2e | Playwright, web | Wrong password message | the page shows the generic message and no cookie is set | K-1.4.1 |
| T-WEB-021 | F-WEB-09 | component | web component | Store holds only shared UI state | only the cart lines and the signed-in role are present | K-1.4.1 |
| T-WEB-022 | F-WEB-09 | unit | web module | Query keys per resource | the keys differ and are stable | K-1.4.1 |
| T-WEB-046 | F-WEB-20 | integration | web with database or fakes | Tokens never reach the browser | none are found | K-1.4.1 |
| T-WEB-047 | F-WEB-20 | unit | web module | Invalid upstream body | the result is unavailable | K-1.4.1 |
| T-A11Y-003 | NF-A11Y-02 | e2e | Playwright, web | Tab order | focus follows the visual order and each stop shows a ring | K-1.4.1 |
| T-A11Y-004 | NF-A11Y-02 | e2e | Playwright, web | Target size | each is at least 44 by 44 px | K-1.4.1 |
| T-A11Y-005 | NF-A11Y-03 | component | web component | One live region | exactly one polite region exists | K-1.4.1 |
| T-A11Y-006 | NF-A11Y-03 | component | web component | Decision words | each shows a word | K-1.4.1 |
| T-A11Y-007 | NF-A11Y-04 | e2e | Playwright, web | Three widths | there is no horizontal scroll | K-1.4.1 |
| T-SEC-011 | NF-SEC-06 | API | web HTTP API | Foreign origin is refused | status is 403 E_ORIGIN | K-1.4.1 |
| T-SEC-012 | NF-SEC-06 | API | web HTTP API | Missing origin is refused | status is 403 E_ORIGIN | K-1.4.1 |
| T-SEC-014 | NF-SEC-08 | API | web HTTP API | Web headers | the headers are present | K-1.4.1 |
| T-SEC-015 | NF-SEC-08 | API | web HTTP API | Service headers | nosniff and no-store are present and X-Powered-By is absent | K-1.4.1 |
| T-ST-001 | NF-ST-01 | unit | web module | Ownership table is covered | each module exists | K-1.4.1 |
| T-ZT-016 | NF-ZT-08 | component | web component | Bad URL parameter | the not-found page is shown | K-1.4.1 |
| T-ZT-017 | NF-ZT-08 | component | web component | Bad storage is dropped | it is discarded | K-1.4.1 |
| T-ZT-018 | NF-ZT-09 | unit | web module | No fetch in components | none are found | K-1.4.1 |
| T-ZT-019 | NF-ZT-10 | unit | web module | Import boundary check | all go through index.ts | K-1.4.1 |
| T-WEB-007 | F-WEB-03 | e2e | Playwright, web | Home shows cards | 8 cards and 4 categories are shown | K-2.2.1 |
| T-WEB-008 | F-WEB-03 | e2e | Playwright, web | Category page | only that category's listings are shown | K-2.2.1 |
| T-WEB-009 | F-WEB-03 | component | web component | Catalog error state | the error state with retry is shown | K-2.2.1 |
| T-WEB-010 | F-WEB-04 | e2e | Playwright, web | Filters apply | the list and the count update | K-2.2.1 |
| T-WEB-011 | F-WEB-04 | component | web component | Empty results | the empty state is shown | K-2.2.1 |
| T-WEB-012 | F-WEB-04 | e2e | Playwright, web | Filters work by keyboard | the results update and focus returns to the results heading | K-2.2.1 |
| T-WEB-013 | F-WEB-05 | e2e | Playwright, web | Product page content | picture, price, seller and description are shown | K-2.2.1 |
| T-WEB-014 | F-WEB-05 | e2e | Playwright, web | Hidden listing gives not found | the not-found page is shown | K-2.2.1 |
| T-WEB-015 | F-WEB-05 | component | web component | Description is plain text | the tag is shown as text | K-2.2.1 |
| T-WEB-016 | F-WEB-06 | e2e | Playwright, web | Profile lists items | the seller's listings are shown | K-2.2.1 |
| T-WEB-017 | F-WEB-07 | e2e | Playwright, web | Seller creates a listing | the listing appears under the dashboard with a status | K-2.2.1 |
| T-WEB-018 | F-WEB-07 | e2e | Playwright, web | Buyer sees the offer | the Become a seller action is shown | K-2.2.1 |
| T-WEB-019 | F-WEB-07 | component | web component | Picture picker by keyboard | one picture is selected | K-2.2.1 |
| T-WEB-020 | F-WEB-08 | e2e | Playwright, web | Dashboard lists all statuses | both are listed with status text | K-2.2.1 |
| T-WEB-048 | F-WEB-21 | unit | web module | Twelve pictures exist | there are 12 SVG files each under 4096 bytes | K-2.2.1 |
| T-WEB-049 | F-WEB-21 | component | web component | Alt text is shown | the img has the catalog alt text | K-2.2.1 |
| T-WEB-050 | F-WEB-21 | unit | web module | No raster files | only SVG pictures are present | K-2.2.1 |
| T-ST-005 | NF-ST-05 | component | web component | Single fetch | it contains no query for that data | K-2.2.1 |
| T-WEB-023 | F-WEB-10 | e2e | Playwright, web | Moderator approves | the item leaves the open list | K-4.3.1 |
| T-WEB-024 | F-WEB-10 | component | web component | Rejected change rolls back | the row returns and an error is announced | K-4.3.1 |
| T-WEB-025 | F-WEB-10 | e2e | Playwright, web | Buyer is forbidden | the forbidden page is shown | K-4.3.1 |
| T-WEB-026 | F-WEB-11 | component | web component | Held shown as words | the text Under review is present | K-4.3.1 |
| T-WEB-027 | F-WEB-11 | component | web component | Polling stops on change | polling stops | K-4.3.1 |
| T-ST-002 | NF-ST-02 | component | web component | Server data is not in the store | it holds no listing data | K-4.3.1 |
| T-ST-004 | NF-ST-04 | component | web component | Rollback announced | the old value returns and the status region has the error | K-4.3.1 |
| T-ZT-020 | NF-ZT-11 | integration | web with database or fakes | Direct call is refused | status is 403 E_FORBIDDEN | K-4.3.1 |
| T-WEB-028 | F-WEB-12 | e2e | Playwright, web | Buyer messages a seller | the thread appears with a status | K-5.2.1 |
| T-WEB-029 | F-WEB-12 | e2e | Playwright, web | Seller reads the inbox | the thread and message are shown as text | K-5.2.1 |
| T-WEB-030 | F-WEB-12 | component | web component | Injection-like text is plain | the text is shown unchanged and nothing is executed | K-5.2.1 |
| T-WEB-031 | F-WEB-13 | e2e | Playwright, web | Add to cart | the header count shows 1 | K-5.4.1 |
| T-WEB-032 | F-WEB-13 | component | web component | Corrupt storage is discarded | the cart is empty and no error page is shown | K-5.4.1 |
| T-WEB-033 | F-WEB-13 | component | web component | Prices come from catalog | the price field is ignored and the catalog price is shown | K-5.4.1 |
| T-WEB-034 | F-WEB-14 | e2e | Playwright, web | Checkout completes | the confirmation shows the number and status | K-5.4.1 |
| T-WEB-035 | F-WEB-14 | component | web component | No card field exists | no input accepts card data | K-5.4.1 |
| T-WEB-036 | F-WEB-15 | e2e | Playwright, web | History lists orders | the order is shown | K-5.4.1 |
| T-WEB-037 | F-WEB-15 | component | web component | Empty history | the empty state is shown | K-5.4.1 |
| T-WEB-038 | F-WEB-16 | e2e | Playwright, web | Seller order lines | the line is shown | K-5.4.1 |
| T-ST-003 | NF-ST-03 | component | web component | Count is derived | no count field exists and the header shows 2 | K-5.4.1 |
| T-WEB-039 | F-WEB-17 | e2e | Playwright, web | Summary with count | the page shows the share and the text of 6 reviews | K-5.6.1 |
| T-WEB-040 | F-WEB-17 | component | web component | Few reviews note | the few-reviews note is shown | K-5.6.1 |
| T-WEB-041 | F-WEB-17 | component | web component | Model note is present | the note about the model and no neutral class is present | K-5.6.1 |
| T-WEB-042 | F-WEB-18 | e2e | Playwright, web | Eligible buyer sees the form | the review form is shown | K-5.6.1 |
| T-WEB-043 | F-WEB-18 | e2e | Playwright, web | Others see no form | a short reason is shown instead of the form | K-5.6.1 |
| T-WEB-044 | F-WEB-18 | component | web component | Stars by keyboard | the rating changes and is announced | K-5.6.1 |
| T-WEB-045 | F-WEB-19 | e2e | Playwright, web | Trend table | a table of 8 weeks is shown | K-5.6.1 |
| T-WEB-051 | F-WEB-22 | e2e | Playwright, web | Buyer sees Under review | the status words Under review are shown | K-6.4.1 |
| T-WEB-052 | F-WEB-22 | e2e | Playwright, web | Moderator sees order summary | total, item count and score are shown and no address | K-6.4.1 |
