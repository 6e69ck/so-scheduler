# Users and RBAC

[stated] (2026-11-10) User records use an eight-character hexadecimal `id` as the main identifier and include `displayName`, `fullName`, and ISO8601 time fields. Admins have access to administration and special post creation.

[observed] (2026-11-10) Public roster projections expose only member-facing identity fields; private user fields and admin data are server-filtered. See [native event details](../so-hub-app-v2/event-details.md).
