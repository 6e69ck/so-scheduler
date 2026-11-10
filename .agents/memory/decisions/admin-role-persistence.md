# Administrator role persistence

[stated] (2026-11-10) Existing administrators must remain administrators; profile edits should never change account roles.

[observed] (2026-11-10) Role and lifecycle changes are separate from account-detail edits. The API only permits promotion from member to admin and rejects admin-to-member changes; suspension remains the way to restrict an administrator's access. Mongoose query and document middleware enforce the same no-demotion rule for model writes.

[observed] (2026-11-10) Access changes use the expected prior role/status as a compare-and-set guard so stale Management screens cannot overwrite newer access settings.

[observed] (2026-11-10) This decision is implemented by [API account lifecycle and management](../projects/so-api-v2/account-lifecycle-management.md) and [native Management](../projects/so-hub-app-v2/account-lifecycle-management.md).
