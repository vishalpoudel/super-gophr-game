-- Super Gopher Bros — Postgres initialization
-- Runs automatically on first container start (mounted into
-- /docker-entrypoint-initdb.d/). Creates one database per stateful service
-- as defined in docs/CONTRACT.md.
--
-- User/pass are the default `postgres`/`postgres` (set via env in docker-compose).
-- CREATE DATABASE cannot run inside a transaction block, so each is standalone.

CREATE DATABASE authdb;
CREATE DATABASE profiledb;
CREATE DATABASE leaderboarddb;
CREATE DATABASE notificationdb;
