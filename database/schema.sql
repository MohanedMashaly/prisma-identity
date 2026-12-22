CREATE SCHEMA IF NOT EXISTS prisma_auth;
REVOKE ALL ON SCHEMA prisma_auth FROM PUBLIC;

CREATE TABLE IF NOT EXISTS prisma_auth.project_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  project_name text NOT NULL,
  verification_token_hash bytea NOT NULL UNIQUE,
  verification_expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_registrations_email_created_idx
  ON prisma_auth.project_registrations (lower(email), created_at DESC);
CREATE INDEX IF NOT EXISTS project_registrations_expiry_idx
  ON prisma_auth.project_registrations (verification_expires_at)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS prisma_auth.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_email text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prisma_auth.project_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES prisma_auth.projects(id) ON DELETE CASCADE,
  key_prefix text NOT NULL UNIQUE,
  key_verifier bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  UNIQUE (project_id, id)
);
CREATE INDEX IF NOT EXISTS project_credentials_project_active_idx
  ON prisma_auth.project_credentials (project_id, created_at DESC)
  WHERE revoked_at IS NULL;

ALTER TABLE prisma_auth.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE prisma_auth.projects FORCE ROW LEVEL SECURITY;
ALTER TABLE prisma_auth.project_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE prisma_auth.project_credentials FORCE ROW LEVEL SECURITY;

CREATE POLICY projects_isolation ON prisma_auth.projects
  USING (id = nullif(current_setting('prisma_auth.project_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('prisma_auth.project_id', true), '')::uuid);

CREATE POLICY project_credentials_isolation ON prisma_auth.project_credentials
  USING (project_id = nullif(current_setting('prisma_auth.project_id', true), '')::uuid)
  WITH CHECK (project_id = nullif(current_setting('prisma_auth.project_id', true), '')::uuid);

REVOKE ALL ON ALL TABLES IN SCHEMA prisma_auth FROM PUBLIC;
