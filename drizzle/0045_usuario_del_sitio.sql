-- The site connects as app_user (system_architecture.md, section 24.3): it reads and writes
-- rows, it cannot create, change or drop tables. Migrations keep running as the owner.
-- It is created WITHOUT a password, so it cannot sign in yet. The owner sets the password
-- by hand in the SQL editor of Neon, once per branch (never in this file):
--   ALTER ROLE app_user WITH LOGIN PASSWORD '...';
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN;
  END IF;
END
$$;--> statement-breakpoint
-- Since Postgres 15 nobody but the owner may create tables in public; this keeps it so.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;--> statement-breakpoint
-- The 8 functions (claim_camping_nights, rent_equipment_combo...) run with the permissions
-- of whoever calls them, so app_user also needs the grants on their tables (above).
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user;--> statement-breakpoint
-- Tables, sequences and functions that later migrations create (they run as the owner).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user;--> statement-breakpoint
-- The copies (lib/backup/backup.ts) read the last migration applied. Only reading.
GRANT USAGE ON SCHEMA drizzle TO app_user;--> statement-breakpoint
GRANT SELECT ON drizzle.__drizzle_migrations TO app_user;
