# UIUX.md: look, behaviour and accessibility rules

Status: all nine Parts are built, and the end-to-end run 50920758763 passed. This file is the single source for the visual style and the page behaviour of the web service. Requirements that refer to it: F-WEB-01 to F-WEB-22 and NF-A11Y-01 to NF-A11Y-05 in SPEC.md. Shared numbers (widths, sizes, ratios) are in SPEC.md section 4 and repeated here unchanged.

Goal: a marketplace that looks and feels like a real one (realistic pages, flows and visual design), clean and consistent, not a toy. It is a demo with no real payments. The target is WCAG 2.2 level AA. No compliance claim is made: automated checks do not prove conformance, and the models and pages were not tested with assistive technology users.

## 1. Principles

1. Light theme only. No dark theme.
2. System fonts only. No web fonts and no external requests of any kind from the pages.
3. Plain language. Short labels. Money as `$18.00` with two decimals. The currency is fictional and the banner says so.
4. Colour is never the only signal. Every status and every decision is also written as a word.
5. One polite status region per page announces results (saved, sent, refused, loading finished).
6. Controls are at least 44 by 44 px.
7. Every page works at 320, 768 and 1280 px without horizontal scrolling.
8. Pictures are the 12 original SVG drawings. Each has alt text from the catalog. There are no photos.

## 2. Design tokens

### 2.1 Colour

All values are CSS custom properties defined once. Ratios below come from a throwaway script run on 2026-12-20 using the WCAG relative-luminance formula. They are preliminary: `scripts/contrast-check.mjs` (K-1.1.x, NF-A11Y-01) must reproduce them and fails the build below the required ratio. No ratio was computed by hand.

| Token | Value | Use |
|---|---|---|
| `--bg` | #FFFFFF | Page background |
| `--surface` | #F4F6F8 | Cards, table stripes, footer area above the dark band |
| `--text` | #1A202C | Body text, headings, prices |
| `--muted` | #475467 | Secondary text, captions |
| `--primary` | #1B4B9B | Links, primary buttons, focus ring |
| `--primary-hover` | #143A7A | Hover and pressed state of primary |
| `--border-input` | #667085 | Input and control borders |
| `--border-card` | #D0D5DD | Decorative card borders (not a control boundary) |
| `--banner-bg` | #FFE9A8 | Demo banner background |
| `--banner-text` | #3B2A00 | Demo banner text |
| `--allow-bg`, `--allow-text` | #DCFCE7, #14532D | Allow and Published chips |
| `--flag-bg`, `--flag-text` | #FEF0C7, #7A2E0E | Flag and Under review chips |
| `--block-bg`, `--block-text` | #FEE4E2, #912018 | Block and Not published chips |
| `--info-bg` | #E8F0FC | Information notes |
| `--danger` | #B42318 | Error text, danger button |
| `--star` | #8A5A00 | Filled star icons (always next to the number) |
| `--footer-bg`, `--footer-text` | #1A202C, #E4E7EC | Footer band |
| `--disabled-bg`, `--disabled-text` | #EAECF0, #667085 | Disabled controls |

| Pair | Ratio | Required |
|---|---|---|
| text on bg | 16.32 | 4.5 |
| text on surface | 15.06 | 4.5 |
| muted on bg | 7.69 | 4.5 |
| muted on surface | 7.10 | 4.5 |
| primary on bg (links) | 8.31 | 4.5 |
| primary on surface | 7.67 | 4.5 |
| white on primary (button text) | 8.31 | 4.5 |
| white on primary-hover | 10.96 | 4.5 |
| border-input on bg | 4.97 | 3 |
| border-input on surface | 4.59 | 3 |
| focus ring (primary) on bg | 8.31 | 3 |
| focus ring on surface | 7.67 | 3 |
| banner-text on banner-bg | 11.52 | 4.5 |
| allow-text on allow-bg | 8.30 | 4.5 |
| flag-text on flag-bg | 8.32 | 4.5 |
| block-text on block-bg | 7.18 | 4.5 |
| primary on info-bg | 7.24 | 4.5 |
| star on bg | 5.93 | 3 |
| white on danger | 6.57 | 4.5 |
| danger on bg (error text) | 6.57 | 4.5 |
| footer-text on footer-bg | 13.16 | 4.5 |
| white on footer-bg (footer links) | 16.32 | 4.5 |
| disabled-text on disabled-bg | 4.21 | 3 (disabled controls are exempt, kept readable) |

### 2.2 Typography

Font stack: `system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`. Monospace is not used. Line length for descriptions and reviews is at most 70 characters.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| Caption | 14 / 20 px | 400 | Meta text, chips, helper text. Nothing is smaller than 14 px. |
| Body | 16 / 24 px | 400 | Default text, form inputs |
| Body strong | 16 / 24 px | 600 | Prices in lists, labels |
| H4 | 18 / 28 px | 600 | Card titles, section labels |
| H3 | 20 / 28 px | 600 | Section headings |
| H2 | 24 / 32 px | 700 | Page sections |
| H1 | 30 / 36 px at 320 and 768 px, 36 / 44 px at 1280 px | 700 | One per page |
| Price large | 30 / 36 px | 700 | Product page price |

### 2.3 Spacing, shape and depth

- Spacing scale in px: 4, 8, 12, 16, 24, 32, 48, 64. Page padding is 16 px at 320, 24 px at 768, 32 px at 1280. Card padding is 16 px. Gaps in grids are 16 px (24 px at 1280).
- Container: full width up to 1200 px, centred.
- Radius: 8 px for cards, inputs and buttons, 999 px for chips.
- Borders: 1 px `--border-card` for cards, 1 px `--border-input` for controls. One soft shadow (0 1px 2px at 12 percent black) on cards on hover only. No other shadows.
- Motion: none needed. Where used (menu open), it is shorter than 150 ms and switched off under `prefers-reduced-motion`.
- Icons: a small set of inline SVG icons (cart, search, user, star, menu, close, check, alert). Each is decorative with `aria-hidden` and has a text label next to it, or has an accessible name when alone.

### 2.4 Layout and widths

| Width | Layout |
|---|---|
| 320 px | One column. Header shows logo, cart link and a Menu button. Search is a full-width row under the header. Product grid is 1 column. Tables become stacked rows. |
| 768 px | Two-column product grid. Search sits in the header. Forms use up to 480 px width. Product page shows picture and details side by side from 768 px. |
| 1280 px | Four-column product grid. Filter sidebar of 240 px on the search page. Dashboard uses a left navigation. |

## 3. Components

| Component | Rules |
|---|---|
| Demo banner | Full-width strip above the header on every page. Text exactly: "Demo store: no real payments, sample data". Not dismissible. Uses `--banner-bg` and `--banner-text`. |
| Skip link | First focusable element. Visible on focus. Goes to the main content. |
| Header | Logo (link to home), search form, cart link with item count in words ("Cart, 2 items"), account menu (Sign in, or the user's name with Sign out). At 320 px the links sit under a Menu disclosure button. |
| Breadcrumbs | `nav` with an ordered list. Shown on category, search, product, seller, cart, checkout, order, dashboard, inbox and moderation pages. The current page is plain text with `aria-current="page"`. |
| Footer | Dark band. Links: About this demo, Limitations, Data attribution. Repeats "This is a demo. No real payments." in text. |
| Product card | Picture (4:3, SVG), title (H4 link), price, seller name, rating as text ("4.5 out of 5, 6 reviews") or "No reviews yet". The whole title is the link. No card-wide click trick that hides focus. |
| Price | `Body strong`, tabular numbers. Never rendered by colour alone. |
| Star rating | Filled and empty star icons plus the number as text. Input version is a radio group with five options and visible labels. |
| Sentiment summary | Text: "83% positive (5 of 6 reviews)". Under 5 reviews it adds "Only a few reviews, so this may not be typical." A second line says "Labels come from a small model with no neutral class, so some are wrong." Mixed reviews get the word "Mixed". |
| Review item | Author name, stars as text, date, sentiment word chip (Positive, Mixed, Negative), text as plain text. |
| Decision chip | Words Allow, Flag, Block, with a distinct icon shape (check, flag, stop) and the colours above. Used only on the moderator page. |
| Status chip | Published, Under review, Not published, Pending, with an icon and the words. Owners see these on their own items. |
| Button | Primary (filled `--primary`), secondary (outlined), danger (filled `--danger`). Height 44 px minimum, padding 12 px 20 px, label 16 px 600. Disabled uses `--disabled-*` and `aria-disabled`. |
| Text field | Visible label above the field, helper text below, error text below with an icon and the word "Error:". Height 44 px minimum. Border `--border-input`. `autocomplete` set on name, email, address and password fields. |
| Select and checkbox | Native elements, 44 px targets, visible labels. |
| Picture picker | Radio group of the 12 built-in pictures, each with a label (its name). Arrow keys move, Space or Enter selects. Selected item has a 3 px `--primary` outline and a check icon. |
| Quantity field | Number input 1 to 10 with plus and minus buttons that each have a name. |
| Table | Real `table` with `caption`, header cells and `scope`. At 320 px rows stack with the header text repeated per cell. |
| Pagination | `nav` with Previous, page links and Next. The current page has `aria-current="page"`. |
| Status region | One `role="status"` (polite) element in the shell. All messages go through it. Alerts that need immediate attention use `role="alert"` only for failed submissions, and there is still only one polite region. |
| Empty, loading, error | See section 5. |
| Chart (trend) | A table of 8 weeks is always shown. A simple bar chart is drawn above it and hidden from assistive technology (`aria-hidden`) because the table holds the same data. |

## 4. Pages

Each page has a main landmark, one H1, breadcrumbs where listed, and uses the states in section 5.

| Page | Route | Content | Breadcrumb |
|---|---|---|---|
| Home | / | Search box, category tiles (4), "New arrivals" grid of 8 cards, short trust note ("Listings are checked by small models and by people") | none |
| Category | /c/{slug} | H1 category name, grid of cards | Home, category |
| Search results | /search | Filters (category, minimum and maximum price, sort), result count, grid, pagination. Filters are a form with an Apply button, so it works without scripting. | Home, Search |
| Product detail | /p/{id} | Picture, title, price, seller link, description (plain text), rating summary, Add to cart, Message seller, review list, sentiment summary, review form for eligible buyers | Home, category, product |
| Seller profile | /s/{id} | Seller name, sentiment summary, published listings | Home, seller |
| Cart | /cart | Lines with quantity and remove, subtotal, Checkout button | Home, Cart |
| Checkout | /checkout | Address form, payment step reading "Demo payment, no card needed" with no input, order summary, Place order | Home, Cart, Checkout |
| Order confirmation | /orders/{id} | Order number, status in words, lines, total, note that nothing was charged | Home, Orders, order |
| Order history | /orders | List of own orders with status words | Home, Orders |
| Sign in, sign up | /sign-in, /sign-up | Form, link to the other page. Password fields allow paste and password managers. | Home, Sign in |
| Sell | /sell | Listing form with the picture picker. Buyers see "Become a seller". | Home, Sell |
| Seller dashboard | /dashboard | Navigation links Listings, Orders, Sentiment (not tabs that need arrow keys). Listings table with status words, edit and archive. Orders table. Sentiment trend table and chart. | Home, Dashboard |
| Inbox | /inbox | Thread list, open thread with messages as plain text, reply form | Home, Inbox |
| Moderator queue | /moderation | Open items, priority, source, decision words, scores as numbers with words, text as plain text, note field, Approve and Reject buttons, audit log link | Home, Moderation |

## 5. States and messages

| State | Rule |
|---|---|
| Loading | Server-rendered pages use the framework's loading boundary with a text "Loading" and a skeleton block that has no motion. Browser-side lists show "Loading" in the status region. |
| Empty | A heading, one sentence and one action. Example: "No orders yet. Browse the shop." |
| Error (service down) | "This part of the store is not available right now." with a Retry link. No stack trace, no token, no raw upstream text. |
| Not found | "We could not find that page." with links to Home and Search. Used also for items the user may not see. |
| Forbidden | "You do not have access to this page." with a link to Home. |
| Form error | Error text next to the field and linked by `aria-describedby`; an error summary at the top (role alert) lists each error as a link to its field. Focus moves to the summary after a failed submit. |
| Held, blocked | The owner sees "Under review" or "Not published" and a short reason in words. Other users see nothing. |
| Disagreement signal | Reviews with a rating that disagrees with their text stay visible. The author sees nothing special. Only the moderator queue shows the signal. |
| Rate limited | "Too many attempts. Try again in N seconds." using Retry-After. |

## 6. Accessibility rules

WCAG 2.2 AA is a target and not a compliance claim. No page, document or message in this repository says the site complies or conforms (NF-A11Y-08). Requirements: NF-A11Y-01 to NF-A11Y-08.

Basic rules, each with a test:

- Semantic HTML: a button for every action, a link for every navigation, and no clickable `div` or `span` (NF-A11Y-06). A lint check fails on a click handler on a non-interactive element.
- Labels: every input has a visible label, and its error message is linked to it with `aria-describedby` (NF-A11Y-03).
- Keyboard: everything works by keyboard and every focusable element shows a visible focus state (NF-A11Y-02).
- Colour: meaning is never given by colour alone. Statuses and decisions are words, with an icon as a second signal (NF-A11Y-03).
- Contrast: at least 4.5 to 1 for normal text and at least 3 to 1 for large text (18 pt, or 14 pt bold, and larger) and for component borders. `scripts/contrast-check.mjs` checks every colour pair in section 2 and fails the build below the ratio (NF-A11Y-01).
- Tests: component tests find elements by role or label and never by test id or CSS selector (NF-A11Y-07).

More detail:

- Keyboard: every control is reachable and operable by keyboard. The focus order follows the visual order. There are no keyboard traps. The menu disclosure closes with Escape and returns focus to its button.
- Focus: a 3 px `--primary` ring with a 2 px offset on every focusable element, never removed. Sticky headers do not cover the focused element (scroll padding is set).
- Target size: 44 by 44 px minimum for buttons, links in menus and form controls (stricter than the 24 px minimum of WCAG 2.2). Inline links inside text are exempt from the 44 px rule but have enough line spacing.
- Errors: linked to their fields, announced, with a text description of how to fix them. Required fields are marked in text ("required"), not by colour or an asterisk alone.
- Status: one polite status region. Decisions and statuses are words with icons.
- Authentication: no cognitive test, paste is allowed, `autocomplete` is set (WCAG 3.3.8). Checkout asks for the address once (3.3.7).
- No dragging is required for any action (2.5.7). Consistent help: the footer link "About this demo" is in the same place on every page (3.2.6).
- Structure: `lang="en"`, landmarks (header, nav, main, footer), one H1, heading levels not skipped, page titles that name the page, link text that makes sense alone.
- Zoom and reflow: usable at 200 percent zoom and at 320 px width without horizontal scrolling. Text spacing changes do not hide content.
- Motion and time: no auto-playing content, no time limits, `prefers-reduced-motion` respected.
- Images: alt text for each picture (it describes the object). Decorative icons are `aria-hidden`.
- Automated checks: axe runs on every page at the three widths in GitHub Actions (NF-A11Y-05). Keyboard flows are tested with Playwright. Manual checks with a screen reader are Not verified and not planned in this project.

## 7. Security and content display

- User text (descriptions, messages, reviews, notes) is rendered as text. No HTML, no Markdown and no links are created from it.
- The CSP forbids inline scripts without a nonce and frame embedding (NF-SEC-08).
- Prompt-like text is shown unchanged and is never interpreted.
- No page asks for card data. The payment step has no input.
