# Soaring Eagles v2 prototype

Three independent projects make up the new prototype:

| Project | Responsibility |
| --- | --- |
| `so-api-v2` | Standalone API for the future shared backend |
| `so-hub-site-v2` | Static Astro website with React islands and Tailwind CSS |
| `so-hub-app-v2` | Expo React Native app for iOS and Android |

Install from the repository root with `pnpm install`. Start all three v2 services together:

```sh
pnpm dev:v2
```

This starts the API on port 4100, the Astro site on port 4321, and the Expo ngrok tunnel. The site connects to `http://localhost:4100/api/v2` by default; set `PUBLIC_API_BASE_URL` to override it. Existing environment variables, including `EXPO_PUBLIC_API_URL`, are passed through. Press Ctrl+C to stop the development tasks. The command runs only the three v2 projects.

Alternatively, run each service in its own terminal:

```sh
pnpm dev:v2:api
pnpm dev:v2:site
pnpm dev:v2:app
```

The mobile command uses Expo's ngrok tunnel for WSL. The native Metro configuration now relays `/api/v2` to the local API, so a phone can use that same tunnel for API calls. Leave `EXPO_PUBLIC_API_URL` unset for this automatic development path; set it only for a separately reachable API origin. Restart Expo after changing configuration. See the mobile README.

Native protected screens now require an API-validated session. There is no bundled native demo-data fallback. The backend supports JWT login and a separate MongoDB `v2` database; it can still fall back to server-side seeded memory when MongoDB is unavailable. This remains a development prototype: native push, media uploads, and migration are unfinished. The website is still the earlier sample-capable prototype, with design/auth back-porting deferred.

Migration will follow completion and validation of v2, including reconciliation of shows, staff, invoices, transactions, settings, and subscriptions. Do not target v1 collections.

The initial experience covers Home (Event and Info posts), Notifications, and Events with a collapsible calendar and Going/No RSVP. Event posts can be linked to admin shows or stand alone. Approved members can view published events; admins manage posts and shows. Web and native use the same intended API contract.
