# Post editing and profile updates

[observed] (2026-11-10) `PATCH /api/v2/posts/:id` is admin-only and updates text/attachments while recording edit metadata.
[observed] (2026-11-10) `PATCH /api/v2/users/me` allows profile fields except email and ID and enforces the current image payload limit.
[observed] (2026-11-10) `POST` and `DELETE /api/v2/push-tokens` manage a user's device token; notification read state is updated through `PATCH /api/v2/notifications/:id/read`.

Depends on [users and RBAC](users-and-rbac.md), [active show and post details](active-show-and-post-details.md), and [shared notifications](../so-hub-v2/notifications.md).
