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
