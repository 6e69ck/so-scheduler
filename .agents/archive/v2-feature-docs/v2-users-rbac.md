# Users and RBAC

Status: prototype.

Dependencies: [V2 API foundation](v2-api.md)

Users have eight-character hexadecimal IDs, profile fields, ISO8601 timestamps, member/admin roles, and pending/approved/rejected status. Self-registration supports full registration via `/api/v2/auth/register` requiring:
- **Email** (unique, validated format)
- **Password** (minimum 6 characters, securely hashed with scrypt and salt)
- **Full Name** (mapped to `fullName` and `displayName`)
- **Gender** (required profile field)
- **Date of Birth** (required ISO date / YYYY-MM-DD)

Authentication is handled via `/api/v2/auth/login` returning signed JWT Bearer tokens (via `jose`), verified against persistent MongoDB user records. Protected endpoints require valid Bearer tokens by default. The `x-demo-user-id` header is disabled unless SO_V2_ALLOW_DEMO_AUTH=true outside production; invalid Authorization never falls back to a demo identity. Registration cannot assign admin privileges by email or overwrite an existing account password. Legacy /users creation is admin-only.

## Endpoints
- `POST /api/v2/auth/register`: Creates account with email, name, gender, birthdate, password.
- `POST /api/v2/auth/login`: Authenticates email/username and password, returns JWT token.
- `GET /api/v2/auth/me`: Validates Bearer token and returns authenticated user profile.
- `POST /api/v2/users`: Legacy/admin pending user creation.
- `GET /api/v2/users/pending`: Admin review of pending accounts.
- `PATCH /api/v2/users/:id/status`: Admin approval or rejection.
