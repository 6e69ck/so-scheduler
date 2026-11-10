# Users and RBAC

[stated] (2026-11-10) User records use an eight-character hexadecimal `id` as the main identifier and include `displayName`, `fullName`, and ISO8601 time fields. Admins have access to administration and special post creation.

[observed] (2026-11-10) Public roster projections expose only member-facing identity fields; private user fields and admin data are server-filtered. See [native event details](../so-hub-app-v2/event-details.md).
[observed] (2026-11-10) The public approved-member roster includes each member username so native mention suggestions can resolve the `@username` token to a stable ID; registration accepts a unique 3–24 character lowercase username using letters, digits, or underscores.

~~[observed] (2026-11-10) Registration and member roster state used `pending` and `approved`.~~ superseded 2026-11-10

[observed] (2026-11-10) The canonical lifecycle is `inactive`, `active`, and `suspended`, while the API normalizes legacy states for compatibility; see [account lifecycle management](account-lifecycle-management.md).
