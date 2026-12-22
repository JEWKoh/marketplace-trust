# Architecture

```text
browser -> web (3000) -> identity, catalog, community, orders, moderation
catalog, community, orders -> trust (4006) scores, moderation (4005) holds and decides
community, orders -> catalog, and every service -> identity (who is calling)
moderation -> catalog, community, orders (publish or hide after a decision)
each Node service -> its own schema in one PostgreSQL, with its own role
```

| Service | Port | What it does |
|---|---|---|
| web | 3000 | Pages (Next.js). No database, no business rules. |
| identity | 4001 | Accounts, sessions, roles (Express, Better Auth) |
| catalog | 4002 | Listings, categories, built-in pictures |
| community | 4003 | Messages about a listing, product reviews with sentiment |
| orders | 4004 | Fake orders |
| moderation | 4005 | Moderator queue, decisions, audit log |
| trust | 4006 | Scores text and orders with JSON models (Python, FastAPI) |

Seven services, one PostgreSQL with a schema and a role per service, and a bearer token for each caller and callee pair. Everything listens on 127.0.0.1 only. Details: [SPEC.md](../SPEC.md).
