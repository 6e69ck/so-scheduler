# V2 API, Design, and System Architecture

Date: 2026-11-10

This note describes the current V2 API and native Hub prototype. The Astro site remains a separate scaffold and was not part of the native implementation or review work in this milestone.

## System architecture

```text
Expo Go / React Native app
  ├─ Expo Router screens and native UI
  ├─ authenticated API client (Bearer JWT)
  └─ configured API origin ───────► so-api-v2 (Express 5 / TypeScript)
                                       ├─ JWT authentication and role checks
                                       ├─ MongoDB database: v2
                                       └─ in-memory demo fallback if MongoDB is unavailable

Astro site scaffold (separate project; not back-ported in this milestone)
```

- **API:** `so-api-v2/src/index.ts` loads environment configuration, checks auth configuration, connects MongoDB, then serves the Express app. `src/app.ts` owns auth, bootstrap, feed, notifications, RSVP, and member administration. `src/admin-routes.ts` owns event/show administration, active-show retrieval, transactions, and invoices. `src/auth.ts`, `src/db.ts`, and `src/types.ts` contain auth, Mongoose schemas/connection, and shared API shapes.
- **Storage:** V2 uses the MongoDB `v2` database and the `users`, `shows`, `events`, `posts`, `notifications`, `transactions`, `invoices`, and `misc` collections. V2 schemas extend V1 scheduling records in that isolated database. If MongoDB is unavailable, the API reports `demo-memory` and serves in-memory demo data; this mode is not durable.
- **Native app:** `so-hub-app-v2/src/app` contains Expo Router screens. `src/lib/api-client.ts` performs HTTP requests; `session.ts` handles login, token persistence, bootstrap, and API operations; `hub-context.tsx` gates all Hub screens until the API verifies an approved account. Detail routes use full-screen modals. The API origin must be reachable from the device; an Expo Metro tunnel does not by itself expose a separate API port.
- **Web:** `so-hub-site-v2` is the separate Astro project intended for a mostly static website with React islands. It was intentionally left untouched during this native-first milestone.

## API routes

All routes are rooted at `/api/v2`, except `GET /health`. Admin-only routes require the authenticated admin role; member routes require an approved account. Public invoice routes use an opaque invoice hash.

| Area | Routes | Access / purpose |
|---|---|---|
| Health | `GET /health` | Reports API health and whether storage is MongoDB or demo memory. |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Registration creates a pending account; login and session verification use JWT. |
| Bootstrap | `GET /bootstrap` | Approved user's initial profile, directory, posts, events, and notifications. |
| Posts | `GET /posts`, `GET /posts/:id`, `POST /posts` | Approved users read; admins create. Creation persists in-app notifications for other approved members; mentions are high priority. |
| Events | `GET /events`, `GET /events/:id`, `POST /events`, `PATCH /events/:id`, `DELETE /events/:id`, `POST /events/:id/rsvp` | Approved users browse, inspect, and RSVP; admins create/update/delete. Event details include roster; admins also receive scheduling financial details. |
| Notifications | `GET /notifications`, `PATCH /notifications/:id/read` | A user reads and marks their own notifications read. |
| Users | `POST /users`, `GET /users/pending`, `PATCH /users/:id/status` | Admin member creation and approval/rejection. |
| Active show | `GET /active-show` | Returns the approved user's assigned show for the current Toronto date, with operational details only. Legacy staff-name matching must be unique; stable V2 user IDs are preferred. |
| Scheduling shows | `GET /shows`, `GET /shows/:id`, `POST /shows`, `PATCH /shows/:id`, `DELETE /shows/:id` | Admin CRUD. Child shows inherit shared billing/contact/price fields from a top-level parent; schedule and staffing stay independent. |
| Transactions | `GET /transactions`, `GET /transactions/:id`, `POST /transactions`, `PATCH /transactions/:id`, `DELETE /transactions/:id` | Admin ledger operations, optionally scoped by event/show. |
| Invoices | `GET /invoices`, `GET /invoices/:id`, `POST /invoices`; `GET /invoices/public/:hash`, `GET /invoices/public/:hash/view` | Admin invoice creation/inspection; public hash-based invoice data and HTML view. |

## Native design methodology

- **Mobile first:** safe-area-aware top bar, compact Home / Notifications / Events tabs, readable touch targets, and full-screen post/event details.
- **Simple hierarchy:** Home leads with the feed and eligible active show. Events put the calendar directly above a vertical event list and collapse the calendar at a scroll threshold. Notifications refresh when focused.
- **Established Hub palette:** shared dark palette, restrained borders/corners, compact spacing, plain text labels instead of redundant badges or oversized headings.
- **Operational show editing:** human labels, linked-show selection first, inherited fields visibly locked, and default-collapsed Date / Time, Billing, Client Contact, Billing Contact, and Price groups. Toronto-local time input is selected in a 24-hour picker and checked for daylight-saving gaps.
- **Control alignment:** text glyphs are not used as icon controls. Icons are currently aligned native View geometry; they are not SVG assets because `react-native-svg` is absent and this work preserves the instruction not to edit package dependencies.
- **Post content:** post details render a small dependency-free Markdown subset (headings, emphasis, inline code, links, quotes, and lists). Image attachments open in an in-app full-screen viewer. Video URLs currently hand off to the platform because no native video player package is installed.

## Review record and known limits

Five separate read-only subagent review rounds covered API/security, native visual alignment and interactions, show editor semantics, cross-layer contracts, and a final adversarial pass. Findings fixed included unique identity checks for legacy active-show staff names, both ObjectId/string transaction references in the link guard, resetting editor drafts on cancel/reopen, strict surcharge parsing, Markdown text styling, and Markdown descriptions. Native typecheck, native lint, and API typecheck passed after fixes. No tests were run as part of this task.

The review confirmed two package-constrained requirements remain incomplete: icons use native View geometry rather than SVG, and videos open externally rather than playing in-app. Adding either native library would change dependencies, which was explicitly avoided. The native screens and API do not yet provide a device-level push delivery service; notifications in this prototype are persisted in-app records.
