# Database

MongoDB is accessed through Prisma. Primary keys are UUID strings stored in MongoDB `_id` fields; timestamps use `createdAt` and `updatedAt`, with `deletedAt` on user/activity soft-deletion paths. Unique constraints and indexes protect common list, status, ownership, and capacity operations. Local and production MongoDB deployments must be replica sets because multi-document Prisma transactions are used.

## Models

The schema includes:

- User, UserProfile, AuthSession, EmailVerification, PhoneVerification.
- IdentityVerification and VerificationAttempt.
- ActivityCategory, Activity, ActivityRequirement, ActivityParticipant, ActivityRequest, Match.
- Conversation, ConversationParticipant, Message, CallSession.
- SafetyCheck, ProximityVerification, ActivityCheckIn.
- Report, Block, Review, Notification, EmergencyContact.
- ActivityPayment, Payment, Refund, Payout, Dispute.
- AuditLog and AdminAction.

Payment records contain amounts, currency, provider references, and workflow status only. Raw card details and bank credentials are out of scope. Identity files belong in a private object-storage provider, not these collections.

## Location privacy

Discovery uses an approximate area label and optional approximate coordinates. Exact-location storage is reserved for application-encrypted ciphertext; public list/detail queries round marker coordinates to two decimal places and omit exact addresses. Exact addresses must not be inserted into public activity descriptions or serialized ORM objects. Deployments requiring radius search can add a MongoDB `2dsphere` index over a deliberately coarse public representation with private access control.

## Migration and seed

```powershell
npm run db:replica-set
npm run db:generate
npm run db:push
npm run db:seed
```

Or run `npm run db:setup --workspace backend` from the repository root. The seed creates activity categories only. It deliberately avoids synthetic verified identities. Prisma does not support SQL migration history for MongoDB; `db:push` applies the current datamodel and indexes. Review this operation and back up existing databases before using it in production. Audit-log append-only protection remains an application-level convention because MongoDB has no equivalent to the former PostgreSQL trigger.

## Concurrency

Accepting a request uses a replica-set transaction, a conditional capacity update, and atomic writes for request, participant, match, and audit records. A zero-row capacity update returns a full-activity conflict. MongoDB may abort concurrent write-conflicting transactions; those return a capacity conflict rather than exceeding the configured limit.
