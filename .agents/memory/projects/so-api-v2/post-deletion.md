# Post deletion

[stated] (2026-11-10) Post editing must include a delete button with confirmation.

[observed] (2026-11-10) The native editor confirms deletion before calling the admin-only `DELETE /api/v2/posts/:id` endpoint; deletion also removes post notifications and updates the current session feed. Linked shows remain intact.

[observed] (2026-11-10) Depends on [users and RBAC](users-and-rbac.md), [post endpoints](post-editing-and-profile.md), and [native post editing](../so-hub-app-v2/edit-posts.md).
