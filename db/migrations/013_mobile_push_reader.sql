BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'crm_push_reader') THEN
    CREATE ROLE crm_push_reader NOLOGIN;
  END IF;
END
$$;

GRANT CONNECT ON DATABASE nocobase TO crm_push_reader;
GRANT USAGE ON SCHEMA public TO crm_push_reader;
GRANT SELECT ("userId", "createdAt", status)
  ON TABLE public."notificationInAppMessages" TO crm_push_reader;

COMMIT;
