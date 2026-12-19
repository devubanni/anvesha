# Anvesha

Anvesha is a responsive activity-discovery and participation platform. It pairs a React dashboard and discovery experience with an Express API and MongoDB/Prisma data model. The product is designed around approximate public locations, verified participation, moderation, and platform-managed payment boundaries.

> **Development status:** accounts, activities, join requests, messages, notifications, profiles, and safety actions use the local API/database. Identity documents follow an encrypted manual administrator-review workflow; this is not a KYC provider or liveness check. Payments, calls, and operational moderation are not integrated. Place search uses OpenStreetMap Nominatim and displays approximate-area map previews; selected place coordinates are not saved with activities. Do not process money through the app.

## Implemented foundation

- Responsive dashboard, activity discovery with category/search/price/availability filters, activity details, join-request form, activity draft wizard, authenticated activity list, chat, safety center, policies, profile, and provider-status wallet surface.
- Express API with consistent response envelopes, input validation, JWT access tokens, rotating opaque refresh tokens in HTTP-only cookies, Argon2id passwords, immediate sign-in after registration without email verification, rate limits, security headers, and role checks.
- Password reset uses single-use, expiring tokens. Since email delivery is not configured, development returns the reset token to the reset form; production reports that the email provider is unavailable instead of claiming a reset email was sent.
- Community members can upload an encrypted JPEG, PNG, or WebP profile picture (up to 300 KB). Hosts can open requester profiles from join requests, and accepted participants can open profiles from chat.
- MongoDB schema for accounts, activity lifecycle and group capacity, requests/matches, conversations/messages, verification, safety reports, blocks, reviews, notifications, audit entries, and payment ledger metadata.
- Transactional request acceptance checks the slot limit and writes the participant, match, and audit event together.
- Encrypted government-proof/selfie submission with administrator review, provider boundaries for payments/calling, OpenStreetMap-backed place suggestions, and exact-location-free activity responses.
- Focused API business-rule tests.

Production identity, payment, notification, and calling vendors are not configured. Their absence is reported rather than represented as a successful live integration. Place lookup is provided by OpenStreetMap Nominatim. Real-time chat transport, external email/SMS delivery, and payment lifecycle endpoints remain follow-on work.

## Technology

- Frontend: React, TypeScript, Vite, React Router, TanStack Query, Lucide, responsive CSS.
- Backend: Node.js, TypeScript, Express, Zod, Argon2id, JWT.
- Database: MongoDB replica set and Prisma ORM.
- Tests: Vitest plus browser smoke checks for the interactive frontend.

## Project layout

```text
frontend/
  src/App.tsx                 Demo application shell and responsive product views
  src/data.ts                 Clearly labelled sample activity data
  src/styles.css              Accessible responsive design system
backend/
  prisma/schema.prisma        MongoDB Prisma schema
  src/routes/                 Auth, activities, verification, safety, admin metrics
  src/services/               Business rules, auth, provider boundaries
  src/middleware/             Authorization and centralized error handling
  tests/                      Business-rule tests
docs/
  architecture.md
  api.md
  database.md
  security.md
  payment-flow.md
  verification-flow.md
```

## Requirements and setup

- Node.js 20 or later and npm.
- MongoDB 6 or later configured as a replica set.

Install dependencies from the repository root:

```powershell
npm install
Copy-Item .env.example backend\.env
```

Edit `backend\.env` for the MongoDB URL if needed. Development defaults are intentionally non-production; never use them in a deployed environment.

Initialize the replica set, apply the schema, and seed development data:

```powershell
npm run db:setup --workspace backend
```

The seed is idempotent and checks the backend's resolved `NODE_ENV` before connecting: it refuses production and any non-development/test mode. It creates all 13 activity categories accepted by the website, 10 identity-verified sample users, a separate administrator, two activities per category for each sample user (260 total), 39 shared demo activities, and two synthetic reports. Listings use approximate Bengaluru areas; paid-category listings remain drafts while payments are unavailable. The seed writes a plaintext account/activity export to the git-ignored `demo-seed-data.txt`; treat that file as sensitive and never use these development credentials in production. Sample users use numbered `@anvesha.com` addresses and the same development-only password:

| Account       | Email                          | Purpose                              |
| ------------- | ------------------------------ | ------------------------------------ |
| Host          | `user01@anvesha.com` | Sample activity host                 |
| Viewer        | `user02@anvesha.com` | Browse and view published activities |
| Member 1      | `user03@anvesha.com` | Sample community account             |
| Member 2      | `user04@anvesha.com` | Sample community account             |
| Member 3      | `user05@anvesha.com` | Sample community account             |
| Member 4      | `user06@anvesha.com` | Sample community account             |
| Member 5      | `user07@anvesha.com` | Sample community account             |
| Member 6      | `user08@anvesha.com` | Sample community account             |
| Member 7      | `user09@anvesha.com` | Sample community account             |
| Member 8      | `user10@anvesha.com` | Sample community account             |
| Administrator | `admin@anvesha.com` (`admin`) | Protected admin console |

Password for each sample user: `AnveshaDemo!2025`. Set the administrator password through `DEMO_ADMIN_PASSWORD` in the ignored `backend/.env`; the local seed export contains the login credentials.

Sign in with either the listed email address or username. Administrator tools
are available only to the seeded administrator account and other accounts
explicitly assigned the `ADMIN` role by an operator. User suspension records
the reason, disables the user's activities and messaging without deleting
them, and can be reversed by restoring the account. Admin account deletion is
a soft delete that retains linked records.

The seeded host account is pre-verified solely as a local demo fixture. New accounts must upload a government proof image and selfie and wait for an administrator decision before participating. Paid examples deliberately remain drafts and cannot be discovered or joined while a real payment provider is unavailable; no fake payment transactions are seeded. Synthetic reports are development fixtures, not real user complaints. These credentials and fixture records are for local development/test only and must never be used in production.

## Development and verification

```powershell
npm run dev
npm run build
npm run test
npm run lint
npm run format
```

- Frontend: <http://localhost:5173>
- API health: <http://localhost:4000/api/health>
- API routes and response shape: [docs/api.md](./docs/api.md)
- Admin console: sign in as `admin` (or `admin@anvesha.com`) using `DEMO_ADMIN_PASSWORD` and open `/admin`. The separate admin page shows platform metrics and paginated user, activity, report, and payment data. Use the dataset export control to download CSV reports for users, activities, reports, or payments; exports reflect database records, capped at 5,000 rows. Admin moderation actions require an action reason and are audited.

The frontend demo is intentionally available without paid third-party credentials. Run `npm run dev` from the repository root to start both the frontend and API. Database-backed API operations require a running MongoDB replica set; the API checks the database connection before it starts and logs an explicit error if it cannot connect. The application does not fall back to fake successful API responses.

## Database commands

MongoDB has no Prisma SQL migration history. `npm run db:push` updates collections and indexes from `backend/prisma/schema.prisma`; review schema changes and back up production data before applying them.

The Anvesha rename changes the development MongoDB default database name. Existing local data remains in the previous default database; migrate or restore it before switching an existing installation's `DATABASE_URL`. Existing sessions may require users to sign in again because the JWT issuer/audience and refresh-cookie name are now Anvesha-specific.

## Production build

```powershell
npm run build
npm run start --workspace backend
```

Serve the frontend build from `frontend/dist` using a production web server configured for SPA route fallback. By default, the frontend sends `/api` requests to the same origin, so configure the web server to proxy `/api` to the backend. If the frontend and backend use different origins, set `VITE_API_BASE_URL` to the backend origin when building the frontend and set the backend `FRONTEND_ORIGIN` to the frontend origin. Configure the MongoDB replica-set URL, non-placeholder JWT secrets, a base64-encoded 32-byte PII encryption key, and production provider adapters before deployment.

## Safety and privacy notes

- Public activity responses contain an approximate location label and never select encrypted meeting-location data.
- Identity-verification files are not stored in MongoDB or chat by this foundation.
- Phone numbers accepted during registration are encrypted at rest; the API does not expose them in profile responses.
- `AGE_OF_MAJORITY` is configuration-driven. Confirm the supported jurisdiction and legal age policy before launch.
- Manual administrator review is a starter workflow, not a substitute for a vetted KYC provider or liveness checks. Uploaded identity images are highly sensitive; configure a real KYC provider and complete the documented security/privacy work before production.
- Payments and calls are not processed by the unconfigured adapters. Raw card, CVV, or banking credentials are not collected.
- Contact emergency services directly when there is immediate danger. Anvesha is not an emergency-response provider.

See [docs/security.md](./docs/security.md) and [docs/verification-flow.md](./docs/verification-flow.md) before extending these flows.
