# so-api-v2 routes and architecture

## Purpose

`so-api-v2` is the REST API for the V2 Hub and mobile app. It runs as a Node.js/Express service and uses MongoDB through Mongoose models plus direct MongoDB driver access for V1-compatible financial records. When MongoDB is not connected, the app can use a demo in-memory store. Production authentication does not accept demo user IDs.

## Route summary

Unless a row says Public, routes require a bearer JWT and an active account (legacy approved values remain compatible). Admin routes additionally require `role: admin`. Error responses use JSON with an `error` message.

| Route | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Reports API health and whether it is using MongoDB or demo memory. |
| `POST /api/v2/auth/register` | Public | Creates an inactive member account, username, and password hash. |
| `POST /api/v2/auth/login` | Public | Authenticates with email/password and returns a session token and user data. |
| `GET /api/v2/auth/me` | Authenticated | Reads the current account. |
| `PATCH /api/v2/users/me` | Approved | Updates editable profile fields. |
| `GET /api/v2/bootstrap` | Approved | Returns current user, member directory, posts, shows/events, and notifications for initial app state. Batch directory entries omit profile images; use `GET /users/:id/profile` for one profile. |
| `GET /api/v2/posts` | Approved | Lists posts. |
| `GET /api/v2/posts/:id` | Approved | Reads one post. |
| `POST /api/v2/posts` | Admin | Creates an info or event post, optionally linking it to an existing published event or creating one from ISO timestamps. Resolves mentions and issues notifications. |
| `DELETE /api/v2/posts/:id` | Admin | Deletes a post and its notifications; linked shows remain. |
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
| `GET /api/v2/management/users` | Admin | Lists all accounts for team/lifecycle management. |
| `PATCH /api/v2/management/users/:id` | Admin | Updates profile and contact details only; role and status fields are rejected. |
| `PATCH /api/v2/management/users/:id/access` | Admin | Changes role/status as a separate compare-and-set action; admin roles are never downgraded. |
| `GET /api/v2/users/pending` | Admin | Lists accounts awaiting approval. |
| `PATCH /api/v2/users/:id/status` | Admin | Changes lifecycle status, accepting both legacy and canonical status names. |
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
| `POST /api/v2/uploads` | Admin | Validates a media fingerprint and prepares a direct R2 upload, or reuses an existing object. |
| `POST /api/v2/uploads/part` | Admin | Signs a bounded multipart upload part and renews the active upload lease. |
| `POST /api/v2/uploads/complete` | Admin | Completes and verifies uploaded media, including concurrent deduplication. |
| `POST /api/v2/uploads/abort` | Admin | Cancels an unfinished upload. |
| `GET /api/v2/uploads/read?key=...` | Active member | Checks object availability and returns a temporary private read URL. |
| `POST /mcp` | Active admin (OAuth 2.1 or scoped Bearer token) | Stateless Streamable HTTP MCP endpoint exposing 7 show & invoice tools (`list_shows`, `get_show`, `create_show`, `update_show`, `list_invoices`, `get_invoice`, `create_invoice`; show deletion is disallowed in MCP). `GET`/`DELETE /mcp` return `405`. |
| `GET /.well-known/oauth-protected-resource` (`/.../mcp`) | Public | RFC 9728 OAuth Protected Resource Metadata for MCP discovery. |
| `GET /.well-known/oauth-authorization-server` | Public | RFC 8414 OAuth 2.1 Authorization Server Metadata. |
| `POST /oauth/register` | Public | RFC 7591 Dynamic Client Registration for public PKCE (`S256`) clients. |
| `GET / POST /oauth/authorize` | Admin login | OAuth 2.1 authorization & scope consent screen for active admins. |
| `POST /oauth/token` / `POST /oauth/revoke` | OAuth client | PKCE `S256` code exchange for revocable 30-day tokens and token revocation. |
| `GET /api/v2/admin/mcp/config` | Admin | Returns MCP endpoint URLs, active/revoked token metadata (never plaintext), and recent MCP audit logs. |
| `POST /api/v2/admin/mcp/tokens` | Admin | Issues a scoped revocable bearer token (`se_mcp_...`, shown once). |
| `DELETE /api/v2/admin/mcp/tokens/:id` | Admin | Revokes an MCP bearer or OAuth token immediately. |

The retained V1 admin terminal invoice URL remains `/{locale}/inv/{hash}` (for example `/en/inv/{hash}`); the terminal reads V1 invoices first and can fall back to V2 invoice records.

## Source layout

- `src/index.ts` — process entry, environment setup, MongoDB connection, and server startup.
- `src/app.ts` — Express app, CORS/JSON setup, authentication and membership middleware, auth/profile/feed/notification/RSVP routes, and post notification delivery.
- `src/admin-routes.ts` — show administration, V1 scheduling integration, financial records/invoices, and event detail routes.
- `src/media-routes.ts` / `src/media-store.ts` — private R2 signing, upload metadata, hashing/deduplication coordination, and safe cleanup.
- `src/active-show.ts` — arrival validation, Toronto-day helpers, and active-show selection.
- `src/auth.ts` — password hashing/verification and signed token helpers.
- `src/db.ts` — MongoDB connection and Mongoose models/collection mappings.
- `src/types.ts` — shared user, show, post, notification, event, and store types.
- `src/demo-data.ts` — local demo store fixture.
- `src/app.test.ts` — API route and behavior tests.

## System architecture and design methodology

1. **Separate the V1 scheduling domain from Hub feed events.** V1 scheduling records stay in the `shows` collection with the scheduling field names and `_id` expected by the admin terminal. Normalized Hub show records live in `events`, with an optional `sourceShowId` that points to a scheduling show. This keeps V1 URLs and integrations working while V2 app data is introduced.
2. **Extend imported data in place.** The `shows` model uses `strict: false` and retains legacy fields while adding V2 linkage and Hub publication metadata. Financial collections are read/written using the MongoDB driver where needed to preserve legacy BSON and ID forms.
3. **Use bearer JWT authentication with RBAC.** `resolveViewer` resolves the token subject to a current user record. `requireApproved` gates member functionality; `requireAdmin` gates account administration, show management, and financial operations. Demo identity headers are restricted to explicit non-production opt-in.
4. **Keep role writes separate from profile writes.** `/users/me` and Management details accept only profile fields. Access changes use a separate compare-and-set route, and both the route and Mongoose query/document middleware prevent demoting an existing administrator. Account status can still be changed explicitly to suspend access.
5. **Keep API contracts framework-neutral.** The Astro site and Expo app communicate with the same JSON REST API; client-side state is hydrated from `/bootstrap` and updated with resource routes. The API stays on the VPS behind the existing Cloudflare edge; static hosting choices do not require moving database access into Workers.
6. **Treat notifications as durable app data first.** Posts create per-user notification records; mention and `@everyone` notifications receive high priority. Expo push is an additional delivery channel, and invalid device tokens are pruned.
7. **Fetch profile images on demand.** Batch bootstrap and event roster payloads return identifiers and names without profile-image blobs. The authenticated member-profile route returns one image when an avatar or profile needs it.
8. **Reuse one complete native show editor.** `ShowEditorModal` owns field definitions, validation, and presentation for New show, show-detail edits, and Home event-post creation. Native standalone Hub shows acquire scheduling-backed settings when edited; explicit end dates and registered/legacy RSVPs survive conversion. The V1 terminal remains separate and supports the optional arrival and end-date extensions.
9. **Keep attendance targets advisory.** `capacity`/`neededPeople` describes desired staffing and never blocks a member from joining. Native response controls update immediately and revert if saving fails.
10. **Store private media independently of the API payload.** The app computes SHA-256 incrementally and sends file bytes directly to R2, using bounded multipart chunks up to a 5 GiB file limit. The API deduplicates ready objects, keeps credentials server-side, signs reads for active members, and removes unused uploads after a one-hour grace period only when no post references them. See [R2 setup](R2_SETUP.md).
11. **Keep legacy invoice access stable.** The admin terminal retains its localized invoice URL; V2 financial flows add API records without requiring the admin terminal to be retired.

## Operational notes

- Timestamps exchanged by Hub routes use ISO 8601 strings; scheduling show date/time fields retain the V1 representation.
- The mobile development tunnel is not the production API origin. Invoice links open the admin terminal origin, while API requests use the configured/runtime API origin.
- MongoDB remains reachable only from the VPS API. Cloudflare Workers are not used as a MongoDB client runtime.


## Native design and active shows

Home and Shows use edge-to-edge square cards with compact author/type headers, photo avatars, bottom-of-post RSVP actions, and neutral unselected buttons. SVG icons provide consistent alignment. Home, Notifications, and Management use refresh indicators that do not displace list content. The Shows header eye switches between calendar/upcoming and period-filtered history; one Material-styled period picker handles month/year navigation.

`GET /active-show` is available to all active members, prioritizing an underway arrival/show window and then today's next unfinished published performance. Draft-linked scheduling records cannot bypass Hub visibility. Operational data includes client contact, location, show and arrival times; private notes and financial details are excluded. Arrival defaults to 30 minutes before start, accepts a per-show 0–1440-minute override, and is calculated from ISO times. Home refreshes this card on focus, foreground, and every minute while focused.

Review covered the API/native upload contract and show-editing/active-show paths. Regression tests cover multipart boundaries, deduplication/cleanup, missing files, arrival defaults, draft privacy, multi-day dates, and RSVP preservation. Real R2 transfers and native playback still require bucket credentials and device verification.

## Receipts and accounting

Private receipt submission and administrator review use independent `receipts` / `receiptUploads` collections in V2 and a `receipts/` R2 prefix. See [receipt API, schemas, storage setup, and optional vision analysis](RECEIPTS.md) for routes, role checks, audit/version behavior, and the native accounting navigation. Reimbursement history is read-only in this increment; payment recording/initiating awaits the product decision.

## Production-to-V2 read-only sync & MCP connector

- `scripts/sync-prod-to-v2.ts` exports all `prod` collections with `monitorCommands: true` (enforcing read-only commands and closing `prod` before opening `v2`), backs up `v2` as EJSON under gitignored `.migration-backups/`, and merges missing/newer records into `v2` while preserving local V2 edits, existing users/admins, V2-only invoices/events/posts, and V1 BSON types. `scripts/verify-legacy-api.ts` validates the synced `v2` dataset against the latest snapshot with zero database writes.
- `src/mcp-auth.ts`, `src/mcp-oauth.ts`, and `src/mcp-routes.ts` expose a stateless Streamable HTTP MCP server at `/mcp` with OAuth 2.1 + PKCE (`S256`) + Dynamic Client Registration and scoped revocable bearer tokens (`shows:read`, `shows:write`, `invoices:read`, `invoices:write`). Show deletion (`shows:delete`) is intentionally disallowed in MCP. Set `SO_MCP_PUBLIC_ORIGIN` in production behind Cloudflare so OAuth metadata and `WWW-Authenticate` headers advertise the canonical HTTPS origin. Local CLI/desktop clients can connect via `pnpm mcp:setup` (`scripts/setup-mcp.mjs`) and `scripts/mcp-bridge.mjs`.
