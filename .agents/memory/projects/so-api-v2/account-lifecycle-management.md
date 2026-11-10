# Account lifecycle and admin management

[stated] (2026-11-10) Team access has three canonical account states: `active` (approved team member), `inactive` (awaiting approval), and `suspended` (left the team).

[observed] (2026-11-10) Registration creates an `inactive` user and returns a valid session token so the app can show the approval state without exposing member data.

[observed] (2026-11-10) API responses normalize legacy `approved`, `pending`, and `rejected` values to `active`, `inactive`, and `suspended`, respectively; existing documents are not rewritten by this feature.

[observed] (2026-11-10) Member-only endpoints require an active account, and show response rosters omit known inactive and suspended users from going, not-going, and pending lists.

~~[observed] (2026-11-10) Admins can list accounts with `GET /api/v2/management/users` and update editable user fields, role, or lifecycle state with `PATCH /api/v2/management/users/:id`.~~ superseded 2026-11-10

[observed] (2026-11-10) Admins can list accounts with `GET /api/v2/management/users`; profile/details use `PATCH /api/v2/management/users/:id`, while access changes use the separate `PATCH /api/v2/management/users/:id/access` route.

[observed] (2026-11-10) An administrator cannot change their own role or account state through the Management endpoint, preventing accidental self-lockout.

[observed] (2026-11-10) The existing `/api/v2/users/pending` and `/api/v2/users/:id/status` endpoints remain compatible; status updates accept both canonical and legacy status names.

[stated] (2026-11-10) This feature depends on [API user authentication and RBAC](users-and-rbac.md) and [show roster details](../so-hub-v2/event-rsvps.md).

[observed] (2026-11-10) Native restricted-account messaging and the Management screen are documented in [native account lifecycle UX](../so-hub-app-v2/account-lifecycle-management.md).

[stated] (2026-11-10) The account `nickly88@pm.me` must have administrator access.

~~[observed] (2026-11-10) The API repairs this account's role to `admin` when it resolves the account and rejects Management updates that would demote it; `SO_V2_PRIMARY_ADMIN_ID` can override the stable ID for a deliberate environment migration.~~ superseded 2026-11-10

[stated] (2026-11-10) Existing administrators must remain administrators; permission changes should require an explicit access-management action.

[observed] (2026-11-10) Ordinary profile/details updates never include `role` or `status`. The Management details route rejects access fields; the separate access route compares the expected prior role/status and refuses admin-to-member transitions. Mongoose query and document middleware also reject downgrading any existing admin.

[observed] (2026-11-10) Native Management saves profile details separately from account access. Access changes require a separate confirmation; admin roles cannot be downgraded.

[stated] (2026-11-10) The role persistence policy is recorded in [administrator role persistence](../../decisions/admin-role-persistence.md).
