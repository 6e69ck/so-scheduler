# Soaring Eagles Hub V2 — mobile prototype

Expo SDK 58 / React Native app. The three tabs mirror the Astro site: Home feed, Notifications, and Events with a collapsible calendar and Going/No RSVP controls.

The native design uses the original hub/admin Catppuccin Mocha colors, compact cells, plain text post labels, and a persistent safe-area top bar. Home is titled Team Hub and its avatar opens Profile, where members can edit their profile and picture while email and ID remain read-only. The native design is being refined first; website back-porting is deferred. See [native design rules](../.agents/v2-native-design.md).

On Events, drag the flat calendar upward and release before 45% of its height to rebound to the top. Crossing that threshold collapses it; the arrow remains below the header and can reopen it. Month changes preserve the collapsed position. Validate gesture feel on Android and iOS before adjusting the threshold. Run `node --test tests/calendar-scroll.test.mjs` for the snap decision checks.

## Run from WSL

At the repository root, install workspace dependencies with `pnpm install`. Then:

```sh
cd so-hub-app-v2
pnpm start:tunnel
```

Open the generated `exp://` URL or QR code in Expo Go. In development, the app derives the Metro server origin from Expo and sends API requests through that origin. The project-owned `metro.config.cjs` forwards only `/api/v2` requests to the API on `127.0.0.1:4100`. The existing Expo ngrok tunnel therefore carries both the app bundle and these API requests. No installed packages are patched.

Start the API too (`pnpm dev:v2` starts all v2 services). If you use a different API port, set `SO_V2_API_PORT` for Metro to match it. For a separately hosted backend, set `EXPO_PUBLIC_API_URL` to its origin, without `/api/v2`. Production builds require that explicit URL and do not use a Metro relay.

Do not set `EXPO_PUBLIC_API_URL=http://localhost:4100` for a physical phone. Remove that override to use the development relay, stop/restart Expo after config or environment changes, and reload the app in Expo Go.

## Notifications and invoice links

In-app notifications are loaded from the API and can be refreshed by pulling down. To deliver remote alerts, configure `EXPO_PUBLIC_EAS_PROJECT_ID`, set up the EAS project, and provide the platform push credentials. Android remote push requires a development build; Expo Go on Android can still be used for the API and in-app notification flow. If the user chooses Not now, the app prompts again after seven days.

Set `EXPO_PUBLIC_ADMIN_URL` to the so-scheduling admin terminal origin to open invoices in its existing `/{locale}/inv/{hash}` page. The V1 invoice lookup checks the V2 `invoices` collection and can fall back to the V2 API. If V2 uses a separate Mongo connection, set `SO_API_V2_URL` on so-scheduling to the API origin (without `/api/v2`).

Registration requires a unique username. In post text, type `@` to choose a user by display name or username; the saved mention uses their username. The post composer’s attachment dialog accepts link, image, and video URLs. YouTube URLs embed in feed and post details, and direct video URLs play inline.

## Session and data behavior

Protected routes are not mounted until a saved Bearer token or a new sign-in has been validated by `/api/v2/bootstrap`. No saved token means a sign-in form without a content fetch. Invalid/expired tokens clear the saved session. API failures show an error and Retry, never bundled member data. Login, registration, RSVP, and publishing always use the API; no local demo login or successful offline writes exist. Old mock tokens are discarded.

The API itself can still use seeded in-memory data when MongoDB is unavailable. Check its `GET /health` response (`mode: mongodb` or `demo-memory`). That is backend storage mode, not a native fallback.

Validation from repository root (uses the existing API project's TypeScript loader):

```sh
pnpm --filter so-hub-app-v2 typecheck
pnpm --filter so-hub-app-v2 lint
pnpm --filter so-api-v2 exec node --import tsx --test ../so-hub-app-v2/tests/*.test.mjs
```

See [native authentication](../.agents/v2-native-auth.md) and [development relay](../.agents/v2-dev-api-relay.md).
