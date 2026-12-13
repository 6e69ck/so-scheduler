# Show reminder re-notification

[stated] (2026-11-10) In admin controls under show details, a "Re-notify" control in the same row as "Publish event to Home" pushes a notification for the show as "Show reminder.. etc" to all members with notifications enabled, working specifically on the Hub V2 app.

[observed] (2026-11-10) Added `POST /api/v2/events/:id/re-notify` (and alias `/notify`) in `so-api-v2` requiring admin permissions. Generates in-app show reminder notifications and pushes Expo notifications to all approved members with registered push tokens, linking to `/event/:id`. In `so-hub-app-v2`, `AdminEventPanel` renders "Publish event to Home" and "Re-notify" side-by-side in `styles.row`, confirming action before sending. Notifications tab navigates directly to `/event/:id` on reminder press.

Depends on [Admin event controls](admin-events.md), [Event details](event-details.md), and [Notifications and refresh](notifications-and-refresh.md).
