# Root v2 development launcher

Status: implemented.

Dependencies: [API foundation](v2-api.md), [Astro website](v2-astro-website.md), [React Native app](v2-native-app.md), [WSL Expo tunnel](v2-wsl-tunnel.md).

Run `pnpm dev:v2` from the repository root to launch the three v2 services through Turborepo with streamed output. The command filters explicitly to `so-api-v2`, `so-hub-site-v2`, and `so-hub-app-v2`. It runs the API and website `dev` tasks and the mobile `start:tunnel` task. Both task types are persistent and uncached.

The website uses `http://localhost:4100/api/v2` unless `PUBLIC_API_BASE_URL` is set. Environment variables are passed through, including `EXPO_PUBLIC_API_URL` for a device-reachable API. The project-owned [Metro relay](v2-dev-api-relay.md) also carries native API requests through the Expo tunnel when no explicit API origin is configured. Ctrl+C stops the development tasks. Individual `dev:v2:api`, `dev:v2:site`, and `dev:v2:app` commands remain available.

Verification: `pnpm --silent dev:v2 --dry=json` resolves exactly three executable tasks, one per v2 project. Existing v1 projects are excluded.
