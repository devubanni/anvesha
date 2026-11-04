# Anvesha backend foundation

The backend is a TypeScript/Express modular monolith backed by MongoDB and Prisma. It uses UUID string identifiers and stores approximate coordinates as WGS84 floating-point latitude/longitude; development does not require a geospatial extension. Sensitive phone and emergency-contact values are encrypted at rest by the application helper. Real identity, payment, map, calling, email/SMS, and push providers are not integrated.

The Prisma client is generated with its standalone binary query engine. This avoids replacing a shared native engine DLL while a local Windows development server is running.

## Local setup

Requirements: Node.js 20 or later and MongoDB 6 or later. Prisma transactions require MongoDB to run as a replica set; the local setup script initializes a single-node `rs0` set.

1. Copy `.env.example` to `.env`. The local MongoDB URL defaults to `mongodb://127.0.0.1:27017/anvesha?replicaSet=rs0`. Replace both JWT secrets and provide a random base64-encoded 32-byte `PII_ENCRYPTION_KEY` (for example, generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`).
2. Ensure MongoDB is running with `replication.replSetName: rs0` in its configuration. From the repository root, run `npm install` and `npm run db:setup --workspace backend`. Setup initializes the local replica set, generates the Prisma client, pushes the schema, and seeds activity categories. It does not create demo identities or erase existing data.
3. Run `npm run dev` for the API. The default port is `4000`.

From the backend folder, the commands are `npm run dev`, `npm run typecheck`, `npm test`, `npm run db:setup`, `npm run db:push`, and `npm run db:seed`. In development and test environments, `db:seed` upserts demo identities, three sample activities for each category, and synthetic reports without deleting existing data. With the development API and local MongoDB running, run the opt-in registration-to-chat-and-safety journey using `RUN_DB_INTEGRATION=true npm test -- tests/platform-journey.integration.test.ts` (PowerShell: `$env:RUN_DB_INTEGRATION='true'; npm test -- tests/platform-journey.integration.test.ts`). It creates unique temporary accounts and removes their test records after the run. Prisma does not provide SQL migrations for MongoDB; `db:push` reconciles indexes and collections from the schema and should be reviewed before production use.

## API outline

- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/verify-email`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, and authenticated `GET/PATCH /api/auth/me`
- Public `GET /api/activities` and `GET /api/activities/:id`; authenticated `GET /api/activities/mine`, `POST /api/activities`, `POST /api/activities/:id/requests`, creator-only request review and acceptance
- Authenticated `GET /api/conversations`, `GET/POST /api/conversations/:conversationId/messages`, and `GET /api/notifications` plus read actions
- Authenticated `POST /api/verification/documents/government-proof`, `POST /api/verification/documents/selfie`, and `GET /api/verification/status`; documents are encrypted at rest and only streamed to admins while review is pending
- Authenticated `POST /api/reports`, `POST /api/users/:userId/block`, and `GET/PUT/DELETE /api/emergency-contact`; admin metrics are at `GET /api/admin/metrics`

Endpoints validate request bodies and parameters with Zod and return a consistent `{ success, data, error }` envelope. The API hashes passwords with Argon2id, issues short-lived JWT access tokens, stores only hashed refresh tokens, rotates refresh tokens, and sends the refresh token in an HTTP-only cookie. The development email verification token is returned only when `NODE_ENV=development`; no email delivery is performed.

Activity requests require an eligible, identity-verified account and acceptance of the activity rules. A creator's acceptance is a MongoDB replica-set transaction with a conditional capacity increment and atomic writes for request, participant, match, and audit records; MongoDB transactions require a replica set, including locally. Enrollment is unique per activity and account. Locations exposed by the activity API are approximate area labels; exact coordinates are not exposed. The optional coordinate fields can support a MongoDB `2dsphere` index in a reviewed future schema change.

## Provider boundaries and limitations

`src/services/providers.ts` defines provider interfaces. Identity verification uses administrator review; no user-facing mock endpoint can mark an account verified. Payment and calling mocks return `NOT_PROCESSED`. Mock maps return an approximate label rather than geocoding, and mock notifications do not deliver anything. Production defaults to unconfigured adapters that fail rather than report success. No provider API credentials or real provider implementation are included.

Reports, directional blocks, moderation statuses, abuse signals, and append-only audit records are foundations, not a finished moderation or trust-and-safety operation. In-app activity conversations and notification records are available to accepted participants and account owners; they do not provide external delivery or real-time transport. Payment, calling, review, and support models do not constitute those complete product features. Before production, add real provider integrations, delivery/retry design, migration-reviewed spatial indexing, observability, secret management, backup/retention policy, and operational moderation workflows.

The default environment values and `.env.example` are for development only. Production startup rejects development secrets and requires a real 32-byte PII encryption key. Configure provider variables as `external` only when a production adapter has actually been implemented; this repository intentionally fails closed instead of simulating success.
