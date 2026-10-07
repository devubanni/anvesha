# Security and privacy

## Implemented controls

- Helmet security headers; CORS limited to the configured frontend origin.
- Global and stricter authentication rate limits; JSON body size limit.
- Argon2id password hashes; short-lived HS256 access JWTs with issuer, audience, and algorithm checks.
- Opaque refresh tokens stored as SHA-256 hashes, HTTP-only/SameSite cookies, expiration, and rotation.
- Zod input validation, centralized error envelopes, database access via Prisma, and object-level activity creator checks.
- Configurable age eligibility, identity verification gate, capacity constraints, request deduplication, block checks, and administrative role checks.
- Encrypted phone-at-rest field using AES-256-GCM; production requires a configured 32-byte key.
- Government proof and selfie uploads accept JPEG, PNG, and WebP images up to 3 MB each. Images are encrypted with AES-256-GCM before storage, are only decrypted through admin-authorized pending-review endpoints, and are deleted after an approval or rejection decision. Decisions are audited and users are notified.
- Activity and safety actions create audit entries.
- Public profile/activity serializers omit private phone, email, exact meeting location, and verification artifacts.

## Deployment requirements

1. Terminate TLS at a trusted proxy and configure the trusted proxy count correctly.
2. Set unique, high-entropy JWT secrets and a randomly generated base64 32-byte `PII_ENCRYPTION_KEY`; store them in a managed secret store.
3. Configure a real email-verification delivery provider and identity/KYC provider before allowing real-world participation.
4. Do not add a user-facing verification bypass; never return document images or government identifiers from public API serializers.
5. Add malware scanning, image-content moderation, and a documented legal retention policy before accepting real identity documents. Current encrypted MongoDB storage does not replace a dedicated compliance-grade identity provider or independent security review.
6. Configure payment webhooks with signature verification, idempotency, reconciliation, refunds, and dispute operations before accepting money.
7. Add CSRF protections if cookie-based authentication is used for state-changing browser requests; current API mutations use bearer access tokens and the refresh cookie is scoped to auth routes with SameSite=Lax.
8. Monitor abuse/report signals and review them with moderators; a single signal must not permanently ban a user.

No security control can make the current development demo suitable for coordinating in-person meetings. Review applicable privacy, age, payment, identity, and consumer-protection law before launch.
