# Part 2: Identity with sign-in pages: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 2: Identity with sign-in pages.

Needs: Part 1

When a service it calls is down: Identity is the only service. If identity is down, web shows a sign-in unavailable message (E_UPSTREAM) and every page that needs a session shows the signed-out view with that message. Nothing is saved.

### F-IDN-01: Sign up   (Part 2)

- R1. WHEN a visitor submits a valid name, email and password (12 to 128 characters) THE system SHALL create an account with role buyer and start a session.
- R2. IF the email is already registered THEN THE system SHALL refuse with E_CONFLICT and a generic message.
- R3. IF a field is invalid or unknown THEN THE system SHALL refuse with E_VALIDATION and change nothing.

Out of scope: Email verification and password reset (no email is sent).

### F-IDN-02: Sign in and sign out   (Part 2)

- R1. WHEN a user submits a correct email and password THE system SHALL start a session that lasts 7 days.
- R2. IF the email is unknown or the password is wrong THEN THE system SHALL refuse with E_UNAUTHENTICATED and the same message for both cases.
- R3. WHEN a signed-in user signs out THE system SHALL delete the session so that it no longer resolves.

Out of scope: nothing beyond what the lines above state.

### F-IDN-03: Resolve a session for other services   (Part 2)

- R1. WHEN a service with a valid token posts a session cookie to the resolve endpoint THE system SHALL return the user id, role, display name and account creation time.
- R2. IF the cookie is missing, expired or unknown THEN THE system SHALL return E_UNAUTHENTICATED.
- R3. IF the caller token is missing or belongs to another link THEN THE system SHALL return E_SERVICE_AUTH.

Out of scope: nothing beyond what the lines above state.

### F-IDN-04: Become a seller   (Part 2)

- R1. WHEN a signed-in buyer asks to become a seller THE system SHALL set the role to seller.
- R2. IF the user is a moderator THEN THE system SHALL refuse with E_FORBIDDEN, because moderator accounts exist only through the seed script.
- R3. WHEN the user is already a seller THE system SHALL return success without change.

Out of scope: nothing beyond what the lines above state.

### F-IDN-05: User lookup for other services   (Part 2)

- R1. WHEN an allowed service asks for a user by id THE system SHALL return only id, display name and role.
- R2. WHEN catalog, community or orders ask for a user by email THE system SHALL return the id only for seed scripts and nothing else.
- R3. IF the id does not exist THEN THE system SHALL return E_NOT_FOUND.

Out of scope: nothing beyond what the lines above state.

### F-IDN-06: Rate limits on sign-in and sign-up   (Part 2)

- R1. WHEN more than 5 sign-in attempts arrive from one client IP in 60 seconds THE system SHALL refuse the extra attempts with E_RATE_LIMIT.
- R2. WHEN more than 10 failed sign-ins target one email in 900 seconds THE system SHALL refuse further attempts for that email with E_RATE_LIMIT.
- R3. WHEN more than 5 sign-up attempts arrive from one client IP in 60 seconds THE system SHALL refuse the extra attempts with E_RATE_LIMIT.

Out of scope: Persistence of counters across restarts (counters are in memory).

### F-IDN-07: Seed accounts   (Part 2)

- R1. WHEN the seed script runs with SEED_PASSWORD set THE system SHALL create 2 buyers, 4 sellers and 1 moderator with fictional @example.test addresses, and a second run SHALL change nothing.

Out of scope: Any password stored in the repository.

### NF-SEC-07: Cookie settings   (Part 2)

- R1. THE session cookie SHALL be HttpOnly, Secure, SameSite Lax, use the Better Auth cookie prefix and expire in 7 days, as documented by Better Auth.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-12: Seed passwords from the environment   (Part 2)

- R1. THE seed scripts SHALL read the password from SEED_PASSWORD, refuse to run when it is missing or shorter than 12 characters and SHALL NOT print it.

Out of scope: nothing beyond what the lines above state.

### F-WEB-02: Sign in and sign up pages   (Part 2)

- R1. WHEN a visitor submits the sign-up form THE system SHALL call identity from the server and show errors next to the fields.
- R2. WHEN a user signs in THE system SHALL store only the session cookie set by identity and SHALL show the account name in the header.
- R3. IF identity refuses THEN THE system SHALL show the safe message, never a stack trace.

Out of scope: nothing beyond what the lines above state.
