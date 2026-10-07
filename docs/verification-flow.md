# Verification flow

1. The signed-in user uploads one government-proof image and one selfie from the profile page. JPEG, PNG, and WebP are accepted up to 3 MB each; the API checks file signatures instead of trusting the browser MIME value.
2. Each image is encrypted with AES-256-GCM using `PII_ENCRYPTION_KEY` before storage. Once both images are present, the account enters `IDENTITY_VERIFICATION_PENDING` and administrators receive an in-app review notification.
3. An administrator opens the pending review queue, views images through an admin-only endpoint, and approves or rejects with a reason. Decisions are recorded in both the admin-action and audit logs.
4. Approval sets the account to `IDENTITY_VERIFIED`; rejection returns it to `REGISTERED` and preserves reviewer feedback for resubmission. The user receives a notification for either decision.
5. The review transaction deletes the encrypted images. User-facing serializers expose only status and rejection feedback, never document data or government identifiers.

This is a manual-review implementation, not a vetted KYC provider, liveness detection, or proof of identity. Admin image access is limited to pending reviews and responses are marked `no-store`. Before accepting real identity documents, add malware scanning, image-content moderation, a documented legal retention policy, operational access controls, and an independent security/privacy review.
