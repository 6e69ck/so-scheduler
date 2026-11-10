# Native API session gate

Status: implemented (2026-11-10).

Dependencies: [Users and RBAC](v2-users-rbac.md), [API foundation](v2-api.md), [React Native app](v2-native-app.md).

HubSession starts in loading state with no member records. HubProvider mounts protected routes only after a Bearer-authenticated bootstrap returns an approved member. No stored token means sign-in without a bootstrap fetch. Old mock tokens and cached profiles cannot grant access. Invalid/expired sessions clear saved credentials; connection failures present an error and Retry without member content. Logout clears visible data immediately; generation checks prevent delayed requests from reopening a signed-out session.

Login, registration, post creation, and RSVPs use the API exclusively. There is no local user creation, email-based role assignment, demo sign-in, bundled member data, or successful offline write. Authentication only completes after API bootstrap validation, not simply because a token exists in storage. A 401/403 from a protected mutation revokes visible session access.

Source: src/lib/session.ts, api-client.ts, hub-context.tsx in so-hub-app-v2. Tests cover cold start, delayed bootstrap, old mock tokens, denied/expired sessions, offline/retry, rejected writes, and logout races. Run from repository root: `pnpm --filter so-api-v2 exec node --import tsx --test ../so-hub-app-v2/tests/session.test.mjs`.

API registration approval policy is a separate concern: this fix respects the current API's membership status. It does not introduce a new approval policy. Backend storage may still be MongoDB or seeded memory; native content always comes from the API.
