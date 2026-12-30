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
- `npx prisma-identity delete --project-name my-app`: delete the remote Identity project and remove its local credentials.
- `npx prisma-identity signout`: clear a CLI account session. This is reserved until a CLI account sign-in flow exists; it is distinct from the app's project secret.
- `npx prisma-identity destroy <project-id>`: permanently remove the remote Identity project and revoke its credentials. This must be explicitly confirmed.

`init` starts email verification and saves the issued project credential locally. The other commands remain placeholders.

## Registration setup

Use Node.js 22+, npm and PostgreSQL 15+. Copy `.env.example` to `.env` and set `DATABASE_URL`, `IDENTITY_PUBLIC_URL`, `EMAIL_API_KEY` and a random `PROJECT_KEY_PEPPER` of at least 32 bytes. Generate the pepper with `openssl rand -base64 32`. Keep it in your secret manager in production.

Apply `database/schema.sql` once using a migration role, then apply `database/registration-pkce.sql`. For an existing installation, apply only the second file if the base schema is already installed. Use a separate non-superuser runtime role with no BYPASSRLS privilege. Grant it schema USAGE, SELECT/INSERT/UPDATE/DELETE on `prisma_auth.project_registrations`, and INSERT on `prisma_auth.projects` and `prisma_auth.project_credentials`. The runtime role must not own the tables.

Run `npm install` and `npm run dev` from the repository root. The server loads the root `.env` if present. Email provider must have an EMAIL_VERIFICATION template that uses the `verification_link` variable. The integration sends to `/email/send-bulk`; confirm the template variable matches your Email configuration.

Build the CLI with `npm run build --workspace prisma-identity`. From the application directory, run the built CLI or install the CLI package and run

```sh
PRISMA_IDENTITY_URL=http://localhost:4000 npx prisma-identity init --email developer@example.com --project-name my-app
```

The registration JSON body contains `email` and `projectName`. The CLI supplies PKCE and loopback metadata in the `x-pkce-challenge`, `x-redirect-uri` and `x-oauth-state` headers.

Open the email link on the machine running the CLI. The browser returns an authorization code to its temporary loopback listener. The CLI uses openid-client to exchange it with its PKCE verifier. The server uses @node-oauth/oauth2-server for authorization code issuance and PKCE verification. The CLI stores the project key in the operating system keychain using keytar. The keychain account identifies the project by its name, owner email, ID and server URL. The project key is returned only once.

Use HTTPS for the public URL in production. Configure ingress rate limits and suppress query strings in proxy access logs because verification URLs contain secrets. The server also limits registration attempts per email. Registration requires the CLI and browser to share a machine. The project key is stored as an HMAC verifier, so changing the pepper invalidates existing credentials.

## Simulate email verification locally

Start the server with `IDENTITY_DEV_MOCK_EMAIL=true npm run dev`. Set
`IDENTITY_PUBLIC_URL=http://localhost:4000` in the server environment. The
server binds to loopback and the CLI opens the verification link automatically.
This mode skips  email ownership verification. It is rejected when
`NODE_ENV=production` or the public URL is not local.

## Delete a project

Run `prisma-identity delete --project-name my-app` to select a saved
project from the OS keychain. If names collide, specify `--email` or set
`PRISMA_IDENTITY_URL` to distinguish servers. The CLI prompts for confirmation
unless `--yes` is supplied. Use `--dry-run` to check access without deleting.

The server authenticates the project key and deletes the project and related
records. The CLI removes its keychain entry after success. Anyone holding the
project key can delete the project. Deletion does not use email verification
or PKCE.

Apply `database/project-deletion.sql` after the base schema and
`database/registration-pkce.sql`. The runtime role needs SELECT and DELETE on
`prisma_auth.projects`, SELECT on `prisma_auth.project_credentials`, and its
existing registration table permissions. Related registration records and
credentials are removed by foreign key cascades. Historical registration rows
without a project reference remain until cleaned up separately.

## Local credential storage

The CLI uses keytar with the system credential store. On Linux this requires
a running Secret Service implementation. The service is `prisma-identity`.
The account contains encoded project metadata, and the password contains the
project key. No local JSON file is required. Older keychain entries without
project names cannot be selected by name and require migration.

Deployed backends still need the project key supplied through their own
secret manager or environment configuration. A developer's local keychain
is not available to a remote deployment.


## Validate the proposed application schema

After project registration, `init` validates a proposed `User` and `UserRole`
addition to `prisma/schema.prisma` or `schema.prisma` in the current directory.

```bash
npx prisma-identity init --email dev@example.com --project-name my-app
npx prisma-identity generate --schema ./prisma/schema.prisma
```

Use `generate` to retry validation locally after a schema error. It needs no project
credential. An existing `User` or `UserRole` name or conflicting database
mapping stops generation. Other authentication-related model names produce
warnings. The proposed schema is validated in memory. No schema files are written.

The CLI currently supports single-file schemas and uses Prisma 6.19 DMMF
tooling. It does not create a session table, run migrations, or connect to
the application database. Schema writing is deferred for now. Use `--schema <path>` with either command to select
a different file.
