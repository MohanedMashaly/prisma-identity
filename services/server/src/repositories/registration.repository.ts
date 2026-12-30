import type pg from "pg";
import type { Database } from "../database/database.js";

export type Registration = {
  id: string;
  email: string;
  project_name: string;
  code_challenge: string;
  redirect_uri: string;
  oauth_state: string;
  code_expires_at: Date | null;
};

export class RegistrationRepository {
  constructor(private readonly db: Database) {}

  async create(input: {
    email: string; projectName: string; tokenHash: Buffer;
    challenge: string; redirectUri: string; state: string;
  }): Promise<boolean> {
    return this.db.transaction(async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended(lower($1), 0))", [input.email]);
      const recent = await client.query<{ count: string }>(
        "SELECT count(*) FROM prisma_auth.project_registrations WHERE lower(email) = lower($1) AND created_at > now() - interval '1 hour'",
        [input.email]
      );
      if (Number(recent.rows[0].count) >= 5) return false;
      await client.query(
        `INSERT INTO prisma_auth.project_registrations
          (email, project_name, verification_token_hash, verification_expires_at, code_challenge, redirect_uri, oauth_state)
          VALUES ($1, $2, $3, now() + interval '30 minutes', $4, $5, $6)`,
        [input.email, input.projectName, input.tokenHash, input.challenge, input.redirectUri, input.state]
      );
      return true;
    });
  }

  async removeUnsent(tokenHash: Buffer): Promise<void> {
    await this.db.pool.query(
      "DELETE FROM prisma_auth.project_registrations WHERE verification_token_hash = $1 AND verified_at IS NULL",
      [tokenHash]
    );
  }

  async findVerification(tokenHash: Buffer): Promise<Registration | undefined> {
    const result = await this.db.pool.query<Registration>(
      `SELECT id, email, project_name, code_challenge, redirect_uri, oauth_state, code_expires_at
       FROM prisma_auth.project_registrations
       WHERE verification_token_hash = $1 AND verification_expires_at > now()
         AND consumed_at IS NULL AND code_challenge IS NOT NULL AND purpose = 'register'`, [tokenHash]
    );
    return result.rows[0];
  }

  async saveCode(id: string, hash: Buffer, expires: Date): Promise<boolean> {
    const result = await this.db.pool.query(
      `UPDATE prisma_auth.project_registrations SET verified_at = now(),
         authorization_code_hash = $2, code_expires_at = least(verification_expires_at, $3)
       WHERE id = $1 AND verification_expires_at > now() AND consumed_at IS NULL`,
      [id, hash, expires]
    );
    return result.rowCount === 1;
  }

  async findCode(hash: Buffer): Promise<Registration | undefined> {
    const result = await this.db.pool.query<Registration>(
      `SELECT id, email, project_name, code_challenge, redirect_uri, oauth_state, code_expires_at
       FROM prisma_auth.project_registrations WHERE authorization_code_hash = $1
         AND code_expires_at > now() AND verification_expires_at > now()
         AND consumed_at IS NULL AND verified_at IS NOT NULL AND purpose = 'register'`, [hash]
    );
    return result.rows[0];
  }

  async revokeCode(hash: Buffer): Promise<boolean> {
    const result = await this.db.pool.query(
      `UPDATE prisma_auth.project_registrations SET authorization_code_hash = NULL
       WHERE authorization_code_hash = $1 AND code_expires_at > now() AND consumed_at IS NULL`, [hash]
    );
    return result.rowCount === 1;
  }

  async findProjectCredential(projectId: string, prefix: string): Promise<{
    credential_id: string; key_verifier: Buffer; owner_email: string; name: string;
  } | undefined> {
    return this.db.transaction(async (client) => {
      await client.query("SELECT set_config('prisma_auth.project_id', $1, true)", [projectId]);
      const result = await client.query<{ credential_id: string; key_verifier: Buffer; owner_email: string; name: string }>(
        `SELECT c.id AS credential_id, c.key_verifier, p.owner_email, p.name
         FROM prisma_auth.projects p JOIN prisma_auth.project_credentials c ON c.project_id = p.id
         WHERE p.id = $1 AND c.key_prefix = $2 AND c.revoked_at IS NULL`, [projectId, prefix]
      );
      return result.rows[0];
    });
  }

  async deleteProject(projectId: string, credentialId: string): Promise<boolean> {
    return this.db.transaction(async (client) => {
      await client.query("SELECT set_config('prisma_auth.project_id', $1, true)", [projectId]);
      const deleted = await client.query(
        `DELETE FROM prisma_auth.projects p
         WHERE p.id = $1 AND EXISTS (
           SELECT 1 FROM prisma_auth.project_credentials c
           WHERE c.id = $2 AND c.project_id = p.id AND c.revoked_at IS NULL
         )`, [projectId, credentialId]
      );
      return deleted.rowCount === 1;
    });
  }

  async createProject(registrationId: string, projectId: string, prefix: string, verifier: Buffer): Promise<void> {
    await this.db.transaction(async (client: pg.PoolClient) => {
      const result = await client.query<{ email: string; project_name: string }>(
        `UPDATE prisma_auth.project_registrations SET consumed_at = now(), authorization_code_hash = NULL
         WHERE id = $1 AND consumed_at IS NULL AND verification_expires_at > now()
         RETURNING email, project_name`, [registrationId]
      );
      if (!result.rows[0]) throw new Error("Registration is no longer available.");
      await client.query("SELECT set_config('prisma_auth.project_id', $1, true)", [projectId]);
      await client.query(
        "INSERT INTO prisma_auth.projects (id, owner_email, name) VALUES ($1, $2, $3)",
        [projectId, result.rows[0].email, result.rows[0].project_name]
      );
      await client.query(
        "INSERT INTO prisma_auth.project_credentials (project_id, key_prefix, key_verifier) VALUES ($1, $2, $3)",
        [projectId, prefix, verifier]
      );
      await client.query(
        "UPDATE prisma_auth.project_registrations SET target_project_id = $2 WHERE id = $1",
        [registrationId, projectId]
      );
    });
  }
}
