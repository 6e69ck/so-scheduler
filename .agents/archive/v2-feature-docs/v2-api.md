# V2 API foundation

Status: prototype.

Dependencies: None.

Standalone Express and TypeScript service in `so-api-v2`, port 4100.
- **Database**: Connected via Mongoose to the dedicated `v2` database (never touching v1 collections). Provides automatic schema initialization and initial dataset seeding. Falls back to in-memory store if MongoDB is offline or in mock tests.
- **Authentication**: JWT token issuance and verification with `jose`, password hashing using Node `scrypt`, and endpoints `/api/v2/auth/register`, `/api/v2/auth/login`, and `/api/v2/auth/me`.
- **Validation**: Run `pnpm --filter so-api-v2 typecheck` and `pnpm --filter so-api-v2 test`.

Current access requires valid Bearer JWT by default. See [native auth](v2-native-auth.md), [development relay](v2-dev-api-relay.md), [show schema extension](v2-show-schema.md), [event details](v2-native-event-details.md), and [one-time copied data](v2-legacy-import.md). Administrative show and financial operations are role-checked on the server.
