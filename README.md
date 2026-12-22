# Prisma Auth

An open-source identity service for Prisma applications. CLI onboarding collects an email and project name, verifies the email in a browser, then issues a project credential for future communication with Prisma Identity.

## Current architecture

- Registration starts as a pending email verification. A project and credential are created after verification.
- The project key is a bearer secret, shown once. The database stores a key prefix and HMAC verifier, not the plaintext key; the HMAC pepper must live outside the database.
- The credential format carries a public project UUID to establish RLS scope. The random secret is still required and verified before the service accepts project operations.
- App auth models will be generated into each app's Prisma schema in a later step; they are separate from this onboarding table.
- The central auth server will own auth policy and JWT issuance. An app-side adapter will use the app's injected Prisma service for auth data operations.
- Protected app requests will verify JWTs locally.

## Workspace

- `services/server`: HTTP identity service (initial scaffold).
- `packages/client`: typed client for the service API.
- `database/schema.sql`: Prisma Auth control-plane onboarding schema.

## Local development

Requirements: Node.js 22+, npm, and PostgreSQL 15+.

1. Copy `.env.example` to `.env` and set `DATABASE_URL`.
2. Apply `database/schema.sql` using a database owner/migration role.
3. Run `npm install`, then `npm run dev`.

This repository is an early scaffold. The schema now models pending registration, verified projects, and project credentials. Browser verification, CLI callback, credential generation/verification, signup/login, adapter endpoints, and token issuance are not implemented yet.
