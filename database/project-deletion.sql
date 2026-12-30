-- Apply after schema.sql and registration-pkce.sql.
ALTER TABLE prisma_auth.project_registrations
  ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'register'
    CHECK (purpose IN ('register', 'delete')),
  ADD COLUMN IF NOT EXISTS target_project_id uuid REFERENCES prisma_auth.projects(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS target_credential_id uuid REFERENCES prisma_auth.project_credentials(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS project_registrations_target_project_idx
  ON prisma_auth.project_registrations (target_project_id)
  WHERE target_project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS project_registrations_target_credential_idx
  ON prisma_auth.project_registrations (target_credential_id)
  WHERE target_credential_id IS NOT NULL;
