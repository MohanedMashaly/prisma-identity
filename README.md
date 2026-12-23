# Prisma Identity

An open-source identity service for Prisma applications.

Prisma Identity provides a simple way to establish and manage project identities. Get started through a CLI that collects your email address and project name, verifies your email through a browser, and issues a project credential for secure communication with Prisma Identity.

## Goals

Open source: Transparent, community-driven identity infrastructure.

Developer-first: Simple CLI-based onboarding and integration.

Project-based identity: Give every application its own identity.

Secure communication: Authenticate projects communicating with Prisma Identity.

Prisma-focused: Built with Prisma-powered applications in mind.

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
- `packages/cli`: the `prisma-identity` executable, organized around command classes.
- `database/schema.sql`: Prisma Auth control-plane onboarding schema.

## CLI command shape

- `npx prisma-identity init`: register the app with Prisma Identity and set up local auth configuration.
- `npx prisma-identity delete`: remove this app's local Identity configuration and generated auth schema. It must not delete the remote Identity project.
- `npx prisma-identity signout`: clear a CLI account session. This is reserved until a CLI account sign-in flow exists; it is distinct from the app's project secret.
- `npx prisma-identity destroy <project-id>`: permanently remove the remote Identity project and revoke its credentials. This must be explicitly confirmed.

The CLI currently defines these commands but their workflows are placeholders. `commander` provides parsing, help, and command registration; each command lives in its own class under `packages/cli/src/commands`.

## Local development

Requirements: Node.js 22+, npm, and PostgreSQL 15+.

1. Copy `.env.example` to `.env` and set `DATABASE_URL`.
2. Apply `database/schema.sql` using a database owner/migration role.
3. Run `npm install`, then `npm run dev`.
