# Native account lifecycle and Management

[stated] (2026-11-10) Management uses the same refresh indicator as other tabs so loading does not shift user rows downward.

[stated] (2026-11-10) Group legacy accounts together under Waiting for approval because they are likely to remain there.

[observed] (2026-11-10) Imported inactive accounts are identified by their preserved `legacyImportId` and displayed in a collapsed Legacy accounts group below ordinary approval requests; expanding it retains access to individual user settings.

[stated] (2026-11-10) Inactive users see “Please wait for admin approval” after login or registration; suspended users see “Your account has been suspended, please contact an admin if you believe this is incorrect.”

[observed] (2026-11-10) The session restores identity through `/api/v2/auth/me` before requesting protected bootstrap data, and keeps a valid token for inactive or suspended accounts while rendering only the restricted-access screen.

[stated] (2026-11-10) Admins have a Management tab after Shows, with lists for active team members, users awaiting approval, and suspended users.

[observed] (2026-11-10) Admins can edit email, username, display and full name, birthdate, gender, phone, description, account status, and role; the immutable user ID is displayed read-only.

[observed] (2026-11-10) The Management editor preloads existing user field values and prevents changing the signed-in administrator’s own role or lifecycle state.

[stated] (2026-11-10) This feature depends on [API account lifecycle and management](../so-api-v2/account-lifecycle-management.md), [native session gate](native-session-gate.md), and [show event details](event-details.md).
