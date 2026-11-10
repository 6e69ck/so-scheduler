# Home post feed

Status: prototype.

Dependencies: [Users and RBAC](v2-users-rbac.md), [Event posts](v2-event-posts.md)

Home shows Info and Event posts with title, description, body, author, and creation time. The API provides newest-first post reads and admin-only post creation. The web and native clients mirror the feed using sample data or the shared bootstrap contract.

## Limits and remaining work

Production pagination and moderation are not implemented; media behavior depends on each client.
