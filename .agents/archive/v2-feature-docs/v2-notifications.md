# Notifications

Status: prototype.

Dependencies: [Users and RBAC](v2-users-rbac.md), [Home post feed](v2-post-feed.md), [Post mentions](v2-mentions.md)

The API creates per-recipient in-app records for new posts, distinguishing mentions, Info posts, and Event posts. Mentions have high priority. GET notifications and PATCH notification read endpoints support the Notifications tab. Clients display sample or API notification records.

## Visual Accent Hierarchy

In accordance with [Color palette](v2-color-palette.md):
- **High priority** (`priority === 'high'`): Red accent (`#f38ba8`) on left border edge and header label.
- **Events** (`type === 'event'`): Purple Mauve accent (`#cba6f7`) on left border edge and header label.
- **Normal / Info** notifications: No color accent edge; header label renders in muted neutral (`#a6adc8`).

## Limits and remaining work

No APNs, FCM, or browser push is sent. OS permission requests and real delivery are not implemented. Read interaction varies by client in this prototype.
