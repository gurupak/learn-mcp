-- 0003: the name of an enterprise company's own database connection, like HYPERDRIVE_ENTERPRISE.
-- It is only a name from cloudflare.config.ts, never an address or a password.
-- The check refuses an enterprise company with no database name.
alter table "tenant" add column "database" text check ("tier" = 'shared' or "database" is not null);
