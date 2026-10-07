# API

Base path: `/api`. JSON responses use:

```json
{ "success": true, "data": {}, "error": null }
```

Errors use `{ "success": false, "data": null, "error": { "code": "...", "message": "..." } }`. Error responses do not expose database or provider internals.

## Authentication

| Method | Path                 | Purpose                                                                             |
| ------ | -------------------- | ----------------------------------------------------------------------------------- |
| POST   | `/auth/register`     | Create an account and immediately issue an access JWT plus HTTP-only refresh cookie |
| POST   | `/auth/verify-email` | Consume a legacy one-time email-verification token, if present                      |
| POST   | `/auth/login`        | Verify email-or-username credentials and issue an access JWT plus HTTP-only refresh cookie |
| POST   | `/auth/refresh`      | Rotate the refresh token and issue a new access JWT                                 |
| POST   | `/auth/logout`       | Revoke the refresh session and clear its cookie                                     |
| GET    | `/auth/me`           | Return the signed-in user's privacy-limited profile                                 |
| PATCH  | `/auth/me`           | Update the authenticated user's name, city, country, bio, and interests             |

Authenticated API requests use `Authorization: Bearer <access-token>`. Refresh tokens are never returned in JSON.

New registrations return an access token and set the HTTP-only refresh cookie, so the account is signed in immediately. Email verification is not required.

Login accepts `identifier` containing either the account email or username, plus `password`. The legacy `email` field is still accepted for existing clients.

## Activities

| Method | Path                                                   | Purpose                                                                                |
| ------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| GET    | `/activities?cursor=&limit=&category=&city=&freeOnly=` | Paginated, public-safe published activity discovery                                    |
| POST   | `/activities`                                          | Create an activity; verified creators publish immediately, while others are held privately |
| GET    | `/activities/:id`                                      | Retrieve public-safe details                                                           |
| GET    | `/activities/mine`                                     | List the authenticated user's upcoming created, joined, and pending-request activities |
| POST   | `/activities/:id/cancel`                               | Creator-only cancellation of an upcoming activity, including after participants join |
| POST   | `/activities/:id/requests`                             | Submit interest, suitability, experience, and rule acceptance                          |
| GET    | `/activities/:id/requests`                             | Creator-only pending request list                                                      |
| POST   | `/activities/requests/:requestId/withdraw`              | Requester-only withdrawal of a pending join request                                   |
| POST   | `/activities/requests/:requestId/accept`               | Transactionally reserve capacity and create participant/match/audit records            |
| POST   | `/activities/requests/:requestId/reject`               | Creator-only request rejection                                                         |

Discovery and detail reads are public; `/activities/mine` and all write/review operations require authentication. Age-eligible, non-suspended users may submit activities before identity approval; these are stored as `HELD_VERIFICATION`, are visible only in the creator's `/activities/mine` list, and trigger a hold notification. Approving identity verification publishes future held activities and sends a publication notification for each. Capacity failures return `409 ACTIVITY_FULL`. Activities are removed from discovery once their status is full or closed. Public activity DTOs include only coordinates rounded to two decimal places for coarse map markers; exact meeting coordinates and phone/email details are not exposed.

Creators can cancel only their own upcoming published, active, full, or verification-held activity. Cancellation sets status to `CANCELLED` without deleting the record, rejects and notifies all pending requesters, notifies accepted participants, cancels non-terminal matches, closes conversation membership, and writes an audit event. Creators and accepted participants continue to see the cancelled activity in `/activities/mine`; public discovery and join requests exclude it. Requesters can withdraw only their own `PENDING` request; the request transitions to `WITHDRAWN`, the creator is notified, and the requester may submit again later.

## Place search

| Method | Path                   | Purpose                                                                                |
| ------ | ---------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/locations/search?q=` | Search OpenStreetMap Nominatim for matching places (2–100 characters; up to 6 results) |
| GET    | `/locations/reverse?lat=&lon=` | Resolve user-authorized device coordinates to a city and country |

Place search is triggered explicitly by the user (not autocomplete), limited to 30 requests per minute per client, paced to at most one upstream request per second, and cached for 10 minutes on the server and client. Results include an approximate label and temporary map-preview coordinates; activity creation stores coordinates for map markers, while public activity DTOs round those coordinates to two decimal places. The reverse lookup is also only triggered by the user; when they choose Locate me, device coordinates are sent through the backend to the configured reverse-geocoding provider to determine their approximate city and country. With the default location URLs, lookup requests go to OpenStreetMap Nominatim and the interface attributes OpenStreetMap contributors. Configure compatible `LOCATION_SEARCH_URL` and `LOCATION_REVERSE_URL` values in the backend environment to switch services without changing the client.

## Verification and safety

| Method         | Path                                           | Purpose                                                                                |
| -------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| POST           | `/verification/documents/government-proof`     | Upload an encrypted JPEG, PNG, or WebP government proof image (max 3 MB)               |
| POST           | `/verification/documents/selfie`               | Upload an encrypted JPEG, PNG, or WebP selfie (max 3 MB); second image queues review    |
| GET            | `/verification/status`                         | Read the current user's submission/review status and reviewer feedback                 |
| POST           | `/reports`                                     | Report an activity or user for moderator review                                        |
| POST           | `/users/:userId/block`                         | Block another account                                                                  |
| GET/PUT/DELETE | `/emergency-contact`                           | Read, encrypt and save, or delete the user's private emergency contact                 |
| GET            | `/admin/metrics`                               | Administrator-only aggregate platform counts                                           |
| GET            | `/admin/verifications`                         | List pending identity reviews without returning image data                             |
| GET            | `/admin/verifications/:userId/documents/:kind` | Stream a pending image to an administrator only; response is marked no-store           |
| POST           | `/admin/verifications/:userId/review`          | Approve or reject with a reason; audit, notify, and delete stored images                |
| GET            | `/admin/users?limit=&page=`            | Paginated safe account/profile fields, verification status, and activity counts    |
| GET            | `/admin/activities?limit=&page=`       | Paginated activity records, including unpublished drafts                          |
| GET            | `/admin/reports?limit=&page=`          | Paginated safety reports and related public identifiers                           |
| GET            | `/admin/payments?limit=&page=`         | Paginated payment ledger summaries without provider references                    |
| GET            | `/admin/export/:dataset`               | Download a CSV (`users`, `activities`, `reports`, or `payments`)                  |
| POST           | `/admin/users/:userId/suspend`         | Suspend an account and revoke its refresh sessions; requires a reason             |
| POST           | `/admin/users/:userId/restore`         | Restore an account to its applicable verified/registered state; requires a reason |
| POST           | `/admin/activities/:activityId/status` | Archive or cancel an activity; requires status and reason                         |
| POST           | `/admin/reports/:reportId/status`      | Update a report status; requires status and reason                                |

All `/admin/*` routes require an authenticated account whose current database role is `ADMIN`; frontend visibility is not an authorization boundary. Admin user details include profile bio, interests, skills, languages, reliability/completion statistics, email-verification time, and identity-review status/reason, but never password hashes, tokens, encrypted contact data, or document ciphertext. Verification images are encrypted at rest, only streamed during pending review, and deleted after a decision. Moderation changes write both an admin-action record and an audit-log entry. Admin responses omit payment-provider references. CSV exports are capped at 5,000 records and escape spreadsheet formulas.

## Activity chat and notifications

| Method | Path                                      | Purpose                                                   |
| ------ | ----------------------------------------- | --------------------------------------------------------- |
| GET    | `/conversations`                          | List conversations for accepted activity participants     |
| GET    | `/conversations/:conversationId/messages` | Read messages from a conversation the user belongs to     |
| POST   | `/conversations/:conversationId/messages` | Send a text message to a conversation the user belongs to |
| GET    | `/notifications`                          | List account notifications                                |
| POST   | `/notifications/:notificationId/read`     | Mark a notification as read                               |
| POST   | `/notifications/read-all`                 | Mark all notifications as read                            |

Accepting a join request creates or adds the accepted user to that activity's private conversation. Messages are stored in the application database; there is no external messaging or push-notification provider.

Calling, payment, refund, dispute, proximity/selfie verification, and external email delivery are not implemented. Payment views therefore report stored ledger records only; they do not imply that money has been processed. Development verification remains explicitly simulated; no live provider operation is implied.

## Validation and authorization

Zod validates route inputs. Authentication is required for private operations. Creator ownership is checked for request review. Participant eligibility checks configurable age requirements and verification status. Error codes are intended for stable client handling.
