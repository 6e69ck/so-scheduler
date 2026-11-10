# Soaring Eagles API v2 prototype

An isolated Express API for the Hub v2 prototype. It connects to the separate MongoDB `v2` database when configured and falls back to seeded in-memory data when MongoDB is unavailable. In-memory changes reset when the process restarts.

## Run locally

From the monorepo root, install with `pnpm install`, then run `pnpm --filter so-api-v2 dev`. The API listens on port 4100 by default (`PORT` overrides it). Check `GET /health`.

The API requires a Bearer token for member and admin endpoints. Missing or invalid credentials return `401`; authenticated members who lack approval or admin permission receive `403`. Production startup requires `JWT_SECRET`; local development uses a random process-local secret when unset, so tokens expire on restart. This prototype still has permissive CORS and other unfinished production controls. Do not attach it to the production domain.

## Demo identity

Sign in through `POST /api/v2/auth/login`; seeded demo accounts include `maya@soaringeagles.ca` (member) and `jordan@soaringeagles.ca` (admin), each with the local demo password `password123`. `x-demo-user-id` is ignored by default. To explicitly enable header impersonation for local development, set `SO_V2_ALLOW_DEMO_AUTH=true`; it is always disabled when `NODE_ENV=production`. An invalid `Authorization` header never falls back to this demo header.

## API

- `GET /api/v2/bootstrap` → `{ currentUser, users, posts, events, notifications }`
- `GET /api/v2/posts` → `{ posts }`
- `GET /api/v2/events` → `{ events }`
- `GET /api/v2/notifications` → `{ notifications }`
- `POST /api/v2/events/:id/rsvp` with `{ "response": "going" | "no" }` → `{ event }`
- `PATCH /api/v2/notifications/:id/read` → `{ notification }`
- Admin-only legacy route: `POST /api/v2/users` with `username`, `displayName`, `fullName` → `{ user }` with pending status and an unguessable, unshared password
- Admin: `GET /api/v2/users/pending`, `PATCH /api/v2/users/:id/status` with `{ "status": "approved" | "rejected" }`
- Admin: `POST /api/v2/posts` with `type`, `title`, `description`, `body`, optional `attachments`; Event posts also require `event: { startsAt, endsAt, location, capacity?, sourceShowId? }`

All timestamps are ISO8601 UTC strings. Public user IDs are eight lowercase hexadecimal characters. Event posts can carry a `sourceShowId` for a future v2 admin-show link or be standalone. `@username` is resolved to user IDs when an admin publishes. `@everyone` creates high-priority in-app notifications for approved members. Push delivery, link unfurling, and media uploads are not active in this prototype.
