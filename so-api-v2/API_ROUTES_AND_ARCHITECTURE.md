# so-api-v2 routes and architecture

## Purpose

`so-api-v2` is the REST API for the V2 Hub and mobile app. It runs as a Node.js/Express service and uses MongoDB through Mongoose models plus direct MongoDB driver access for V1-compatible financial records. When MongoDB is not connected, the app can use a demo in-memory store. Production authentication does not accept demo user IDs.

## Route summary

Unless a row says Public, routes require a bearer JWT and an approved account. Admin routes additionally require `role: admin`. Error responses use JSON with an `error` message.

| Route | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Reports API health and whether it is using MongoDB or demo memory. |
| `POST /api/v2/auth/register` | Public | Creates a pending member account, username, and password hash. |
| `POST /api/v2/auth/login` | Public | Authenticates with email/password and returns a session token and user data. |
| `GET /api/v2/auth/me` | Authenticated | Reads the current account. |
| `PATCH /api/v2/users/me` | Approved | Updates editable profile fields. |
| `GET /api/v2/bootstrap` | Approved | Returns current user, member directory, posts, shows/events, and notifications for initial app state. Batch directory entries omit profile images; use `GET /users/:id/profile` for one profile. |
| `GET /api/v2/posts` | Approved | Lists posts. |
| `GET /api/v2/posts/:id` | Approved | Reads one post. |
| `POST /api/v2/posts` | Admin | Creates an info or event post, optionally linking it to an existing published event or creating one from ISO timestamps. Resolves mentions and issues notifications. |
| `PATCH /api/v2/posts/:id` | Admin | Edits a post and records editor/time metadata. |
| `GET /api/v2/events` | Approved | Lists shows visible to the caller. |
| `GET /api/v2/events/:id` | Approved | Reads show details and going/not-going/pending roster; admins also receive scheduling and financial details. Unmatched legacy RSVP values remain represented as non-user roster rows. |
| `POST /api/v2/events` | Admin | Creates a Hub show, optionally linked to a V1 scheduling show. |
| `PATCH /api/v2/events/:id` | Admin | Updates show details, status, and scheduling linkage. |
| `DELETE /api/v2/events/:id` | Admin | Deletes a Hub show and its related state. |
| `POST /api/v2/events/:id/rsvp` | Approved | Sets the current user's response to `going` or `no`. |
| `GET /api/v2/active-show` | Approved | Returns the active show card data. |
| `GET /api/v2/notifications` | Approved | Lists the caller's notifications. |
| `PATCH /api/v2/notifications/:id/read` | Approved | Marks one caller-owned notification as read. |
| `POST /api/v2/push-tokens` | Approved | Registers an Expo push token for the current user/device. |
| `DELETE /api/v2/push-tokens` | Approved | Removes a push token belonging to the current user. |
| `POST /api/v2/users` | Admin | Creates a user account. |
| `GET /api/v2/users/:id/profile` | Approved (admin may also view pending users) | Reads a safe member profile on demand, including its profile image; never returns email, phone, or birthdate. |
| `GET /api/v2/users/pending` | Admin | Lists accounts awaiting approval. |
| `PATCH /api/v2/users/:id/status` | Admin | Approves or rejects an account and can set its role. |
| `GET /api/v2/shows` | Admin | Lists V1 scheduling show documents in the V2 `shows` collection. |
| `GET /api/v2/shows/:id` | Admin | Reads one scheduling show. |
| `POST /api/v2/shows` | Admin | Creates a scheduling show. |
| `PATCH /api/v2/shows/:id` | Admin | Updates scheduling fields and synchronizes linked Hub show data. |
| `DELETE /api/v2/shows/:id` | Admin | Deletes a scheduling show. |
| `GET /api/v2/transactions?eventId=...` | Admin | Lists transactions, optionally scoped to a show and its linked parent. |
| `GET /api/v2/transactions/:id` | Admin | Reads one transaction. |
| `POST /api/v2/transactions` | Admin | Creates a transaction. |
| `PATCH /api/v2/transactions/:id` | Admin | Updates a transaction. |
| `DELETE /api/v2/transactions/:id` | Admin | Deletes a transaction. |
| `GET /api/v2/invoices?eventId=...` | Admin | Lists invoices, optionally scoped to a show and its linked parent. |
| `GET /api/v2/invoices/:id` | Admin | Reads an invoice by database ID, public hash, or short hash. |
| `POST /api/v2/invoices` | Admin | Creates deposit, remaining-balance, or custom invoices. |
| `GET /api/v2/invoices/public/:hash` | Public | Reads invoice data by public hash. |
| `GET /api/v2/invoices/public/:hash/view` | Public | Serves the invoice view response. |

The retained V1 admin terminal invoice URL remains `/{locale}/inv/{hash}` (for example `/en/inv/{hash}`); the terminal reads V1 invoices first and can fall back to V2 invoice records.

## Source layout

- `src/index.ts` — process entry, environment setup, MongoDB connection, and server startup.
- `src/app.ts` — Express app, CORS/JSON setup, authentication and membership middleware, auth/profile/feed/notification/RSVP routes, and post notification delivery.
- `src/admin-routes.ts` — show administration, V1 scheduling integration, financial records/invoices, and event detail routes.
- `src/auth.ts` — password hashing/verification and signed token helpers.
- `src/db.ts` — MongoDB connection and Mongoose models/collection mappings.
- `src/types.ts` — shared user, show, post, notification, event, and store types.
- `src/demo-data.ts` — local demo store fixture.
- `src/app.test.ts` — API route and behavior tests.

## System architecture and design methodology

1. **Separate the V1 scheduling domain from Hub feed events.** V1 scheduling records stay in the `shows` collection with the scheduling field names and `_id` expected by the admin terminal. Normalized Hub show records live in `events`, with an optional `sourceShowId` that points to a scheduling show. This keeps V1 URLs and integrations working while V2 app data is introduced.
2. **Extend imported data in place.** The `shows` model uses `strict: false` and retains legacy fields while adding V2 linkage and Hub publication metadata. Financial collections are read/written using the MongoDB driver where needed to preserve legacy BSON and ID forms.
3. **Use bearer JWT authentication with RBAC.** `resolveViewer` resolves the token subject to a current user record. `requireApproved` gates member functionality; `requireAdmin` gates account administration, show management, and financial operations. Demo identity headers are restricted to explicit non-production opt-in.
4. **Keep API contracts framework-neutral.** The Astro site and Expo app communicate with the same JSON REST API; client-side state is hydrated from `/bootstrap` and updated with resource routes. The API stays on the VPS behind the existing Cloudflare edge; static hosting choices do not require moving database access into Workers.
5. **Treat notifications as durable app data first.** Posts create per-user notification records; mention and `@everyone` notifications receive high priority. Expo push is an additional delivery channel, and invalid device tokens are pruned.
6. **Fetch profile images on demand.** Batch bootstrap and event roster payloads return identifiers and names without profile-image blobs. The authenticated member-profile route returns one image only when the user opens that profile.
7. **Keep legacy invoice access stable.** The admin terminal retains its localized invoice URL; V2 financial flows add API records without requiring the admin terminal to be retired.

## Operational notes

- Timestamps exchanged by Hub routes use ISO 8601 strings; scheduling show date/time fields retain the V1 representation.
- The mobile development tunnel is not the production API origin. Invoice links open the admin terminal origin, while API requests use the configured/runtime API origin.
- MongoDB remains reachable only from the VPS API. Cloudflare Workers are not used as a MongoDB client runtime.
