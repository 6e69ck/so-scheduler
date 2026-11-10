# Post details and active show

[observed] (2026-11-10) Home feed cards open a full-screen post detail route that fetches the selected post from the authenticated API. Event links on a post open event details; link attachments use the platform URL handler. See [feed and post behavior](../so-hub-v2/feed-and-posts.md) and [API endpoints](../so-api-v2/active-show-and-post-details.md).

~~[observed] (2026-11-10) Home refreshes bootstrap and requests the active show when focused. The API gates the result to a member assigned by V2 user ID or a unique legacy staff alias. The card shows operational details, roster, a local gear checklist, and contact actions; financial fields are excluded by the API.~~ superseded 2026-11-10

[observed] (2026-11-10) The active-show result is available to all active members and includes arrival timing; Home also refreshes it periodically and on foregrounding. See [active show and arrival behavior](active-show-arrival.md).

[observed] (2026-11-10) New post notifications are created by the API for every other approved user; direct mentions and `@everyone` receive high priority. The Notifications tab refreshes bootstrap when focused. These are in-app records; OS push delivery is separate. See [notifications](../so-hub-v2/notifications.md) and [API endpoints](../so-api-v2/active-show-and-post-details.md).
