# Admin publishing and membership approval

Status: prototype.

Dependencies: [Users and RBAC](v2-users-rbac.md), [Home post feed](v2-post-feed.md), [Event posts](v2-event-posts.md), [Notifications](v2-notifications.md)

The API exposes admin-only publishing and pending-member approval endpoints. Publishing an Event creates both the event and its post, then generates notifications. Publishing Info creates a post and notifications.

## Limits and remaining work

Full admin portal screens, financial records, real authentication, and show management are not implemented.
