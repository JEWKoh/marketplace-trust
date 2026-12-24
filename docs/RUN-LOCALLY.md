# Run it locally

You need Node.js 24, Python 3.12, PostgreSQL 18 with the `psql` client, and `openssl`. It works on macOS and Linux and is not tested on Windows. The first start installs and builds each package, which takes a few minutes.

```bash
pip install -r trust/requirements.txt
ADMIN_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres scripts/run-local.sh up
```

Change the URL to your own PostgreSQL admin login. Then open http://127.0.0.1:3000 and sign in as `buyer1@example.test`, `seller1@example.test` or `moderator1@example.test`. The password is `SEED_PASSWORD` in `.local/run.env`, which the script generates and git ignores. All data is demo data.

```bash
scripts/run-local.sh down    # stop everything, the database stays
scripts/run-local.sh reset   # stop everything and drop the database and the service roles
```

## Configuration

`scripts/run-local.sh up` writes every variable below into `.local/run.env` (git ignored, file mode 600) and starts each service with it. To run a service by hand, copy `.env.example` to `.env` and replace each `CHANGE_ME`.

| Variable | Used by | Purpose | Default or source |
|---|---|---|---|
| `ADMIN_DATABASE_URL` | `scripts/run-local.sh` | PostgreSQL admin login that creates the `marketplace` database and the roles | `postgresql://postgres:postgres@127.0.0.1:5432/postgres` |
| `DATABASE_URL` | each Node service | The service's own role (`identity_svc`, `catalog_svc`, `community_svc`, `orders_svc`, `moderation_svc`) | generated per role, required |
| `TOKEN_<CALLER>_TO_<CALLEE>` | callers and callees | The 21 bearer tokens, one per link, 32 characters or more | generated, required |
| `BETTER_AUTH_SECRET` | identity | Session secret | generated, required |
| `BETTER_AUTH_URL` | identity | Own address | `http://127.0.0.1:4001` |
| `SEED_PASSWORD` | seed scripts | Password of the demo accounts | generated, required |
| `HOST` | every service | Listening address | `127.0.0.1` |
| `WEB_ORIGIN` | web, identity | The one allowed `Origin` | `http://127.0.0.1:3000` |
| `IDENTITY_URL`, `CATALOG_URL`, `COMMUNITY_URL`, `ORDERS_URL`, `MODERATION_URL`, `TRUST_URL` | callers | Addresses of the other services | ports 4001 to 4006 on `127.0.0.1` |
| `MODEL_DIR` | trust | Folder of the model files | `trust/models` |

The script also checks that `node`, `npm`, `python3`, `psql`, `openssl` and `curl` exist, and refuses to start if a database named `marketplace` already exists. Run `scripts/run-local.sh reset` first in that case.

Other pages: [TESTING.md](TESTING.md), [SECURITY.md](SECURITY.md), [PROOF.md](PROOF.md), [LIMITATIONS.md](LIMITATIONS.md) and, for the owner, [BUILD-PROCESS.md](BUILD-PROCESS.md).
