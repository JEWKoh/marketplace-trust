-- Schemas and roles for the five database services (NF-DAT-01, SPEC.md section 7).
-- One schema and one login role per service. A role owns its schema, has no right on any other schema
-- and no right to create objects in public. Trust has no database.
--
-- Run as a superuser, once per database, passwords from psql variables (nothing is stored here):
--   psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -v identity_password=... -v catalog_password=... -v community_password=... \
--     -v orders_password=... -v moderation_password=... -f db/setup.sql
-- A variable that is not set makes psql stop with an error. The script can be run again: roles and
-- schemas that exist are kept and the passwords are set again.
\set ON_ERROR_STOP on

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- identity
SELECT 'CREATE ROLE identity_svc LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'identity_svc')
\gexec
ALTER ROLE identity_svc WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'identity_password';
CREATE SCHEMA IF NOT EXISTS identity AUTHORIZATION identity_svc;
REVOKE ALL ON SCHEMA identity FROM PUBLIC;
ALTER ROLE identity_svc SET search_path = identity;

-- catalog
SELECT 'CREATE ROLE catalog_svc LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'catalog_svc')
\gexec
ALTER ROLE catalog_svc WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'catalog_password';
CREATE SCHEMA IF NOT EXISTS catalog AUTHORIZATION catalog_svc;
REVOKE ALL ON SCHEMA catalog FROM PUBLIC;
ALTER ROLE catalog_svc SET search_path = catalog;

-- community
SELECT 'CREATE ROLE community_svc LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'community_svc')
\gexec
ALTER ROLE community_svc WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'community_password';
CREATE SCHEMA IF NOT EXISTS community AUTHORIZATION community_svc;
REVOKE ALL ON SCHEMA community FROM PUBLIC;
ALTER ROLE community_svc SET search_path = community;

-- orders
SELECT 'CREATE ROLE orders_svc LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'orders_svc')
\gexec
ALTER ROLE orders_svc WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'orders_password';
CREATE SCHEMA IF NOT EXISTS orders AUTHORIZATION orders_svc;
REVOKE ALL ON SCHEMA orders FROM PUBLIC;
ALTER ROLE orders_svc SET search_path = orders;

-- moderation
SELECT 'CREATE ROLE moderation_svc LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'moderation_svc')
\gexec
ALTER ROLE moderation_svc WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'moderation_password';
CREATE SCHEMA IF NOT EXISTS moderation AUTHORIZATION moderation_svc;
REVOKE ALL ON SCHEMA moderation FROM PUBLIC;
ALTER ROLE moderation_svc SET search_path = moderation;
