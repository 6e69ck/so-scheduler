# Post mentions

Status: prototype.

Dependencies: [Users and RBAC](v2-users-rbac.md), [Home post feed](v2-post-feed.md)

The API resolves @username mentions to stable user IDs when publishing. @everyone flags all approved recipients as high priority. Mention metadata is stored on posts rather than relying on display names.

## Limits and remaining work

A rich mention-picker editor and production push priority handling are future work.
