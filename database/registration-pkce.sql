-- Apply after schema.sql to existing installations as well.
ALTER TABLE prisma_auth.project_registrations
  ADD COLUMN IF NOT EXISTS code_challenge text,
  ADD COLUMN IF NOT EXISTS redirect_uri text,
  ADD COLUMN IF NOT EXISTS oauth_state text,
  ADD COLUMN IF NOT EXISTS authorization_code_hash bytea,
  ADD COLUMN IF NOT EXISTS code_expires_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS project_registrations_code_hash_idx
  ON prisma_auth.project_registrations (authorization_code_hash)
  WHERE authorization_code_hash IS NOT NULL;
