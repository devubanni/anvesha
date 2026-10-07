# Architecture

Gatherwell is a modular monolith: one React client, one Express API process, and one MongoDB replica set. The frontend separates page-level flows and the backend separates routes, business rules, providers, middleware, and persistence.

## Runtime

```text
Browser / React Router
  ├── demo UI state and sample content
  └── planned same-origin /api client integration
          │ HTTPS in production; JSON envelope
          ▼
Express API
  ├── middleware: Helmet, CORS, rate limits, auth, validation
  ├── routes: auth, activities, verification, safety, admin metrics
  ├── services: business rules, token lifecycle, provider interfaces
  └── Prisma repositories/client
          │ parameterized Prisma queries and transactions
          ▼
MongoDB replica set
```

The current web experience starts in an explicitly labelled demo workspace. It does not claim that the sample participant, conversations, payment rows, or verification state came from the API. The API is independently runnable and returns errors rather than falling back to success-shaped mock data.

## Trust boundaries

- The server, not the client, decides account eligibility, activity capacity, role authorization, and whether an activity is publicly discoverable.
- Public activity serializers use an allowlist and expose only coordinates rounded to two decimal places for approximate map markers; address, email, phone, and identity artifacts are not returned.
- Identity documents are encrypted before storage and exposed only to administrators for pending review; no user-facing mock endpoint can approve an identity.
- Database transactions keep request acceptance, capacity increment, participant creation, match creation, and audit event consistent.
- Administrative decisions and user safety actions are written to audit records.

## Extending the modules

1. Add an explicit route schema and authorization guard.
2. Put cross-request business invariants in a service rather than a route handler.
3. Use a transaction for multi-model state transitions.
4. Return a minimal response DTO; never serialize ORM models directly.
5. Add a unit/integration test before exposing the operation in the UI.
6. Keep provider credentials server-side and use provider references rather than payment or identity secrets.

## Deliberate boundaries

WebSocket transport, a production map, mail/SMS/push, calling, identity provider, object storage, and payment processing are not configured. Real integrations need provider credentials, regional/legal review, webhook signature verification, retention settings, and operational monitoring; placeholder adapters must not be described as live services.
