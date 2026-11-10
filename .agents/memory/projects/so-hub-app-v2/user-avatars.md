# User avatars and attendee previews

[stated] (2026-11-10) User icons must display profile pictures wherever available, including post authors and show attendees.

[stated] (2026-11-10) Event posts display the first three going users' overlapping profile pictures followed by the going count, aligned left above Going and No; the RSVP section belongs at the bottom of the post, below attachments.

[observed] (2026-11-10) Shared avatars retrieve photos through the existing safe profile endpoint and reuse bounded, short-lived requests keyed by viewer and member identity. Missing, failed, and unregistered profile pictures retain an initial fallback. Current-user avatars use the current session photo immediately.

[observed] (2026-11-10) Post authors in the feed and post details, attendee previews, and show member lists use shared avatars. Profile screens and the top bar already display their available profile pictures.

[observed] (2026-11-10) Depends on [on-demand member profiles](../so-api-v2/member-profiles-on-demand.md), [direct show RSVPs](post-show-rsvp.md), and [event details](event-details.md).
