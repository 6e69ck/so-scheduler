# Account lifecycle and admin management

[stated] (2026-11-10) Team access has three canonical account states: `active` (approved team member), `inactive` (awaiting approval), and `suspended` (left the team).

[observed] (2026-11-10) Registration creates an `inactive` user and returns a valid session token so the app can show the approval state without exposing member data.

[observed] (2026-11-10) API responses normalize legacy `approved`, `pending`, and `rejected` values to `active`, `inactive`, and `suspended`, respectively; existing documents are not rewritten by this feature.

[observed] (2026-11-10) Member-only endpoints require an active account, and show response rosters omit known inactive and suspended users from going, not-going, and pending lists.

[observed] (2026-11-10) Admins can list accounts with `GET /api/v2/management/users` and update editable user fields, role, or lifecycle state with `PATCH /api/v2/management/users/:id`.

[observed] (2026-11-10) An administrator cannot change their own role or account state through the Management endpoint, preventing accidental self-lockout.

[observed] (2026-11-10) The existing `/api/v2/users/pending` and `/api/v2/users/:id/status` endpoints remain compatible; status updates accept both canonical and legacy status names.

[stated] (2026-11-10) This feature depends on [API user authentication and RBAC](users-and-rbac.md) and [show roster details](../so-hub-v2/event-rsvps.md).

[observed] (2026-11-10) Native restricted-account messaging and the Management screen are documented in [native account lifecycle UX](../so-hub-app-v2/account-lifecycle-management.md).

[stated] (2026-11-10) The V2 owner account `e88a0001` (`nickly88@pm.me`) must retain administrator access.

[observed] (2026-11-10) The API repairs this account's role to `admin` when it resolves the account and rejects Management updates that would demote it; `SO_V2_PRIMARY_ADMIN_ID` can override the stable ID for a deliberate environment migration.
