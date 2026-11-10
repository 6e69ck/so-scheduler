# Event RSVPs

Status: prototype.

Dependencies: [Event posts](v2-event-posts.md), [Users and RBAC](v2-users-rbac.md)

Going and No are mutually exclusive responses tied to user IDs. API POST `/api/v2/events/:id/rsvp` validates published events and capacity. Going count updates with the response. Native RSVP controls use the authenticated API exclusively; the older website prototype can still use local samples.

## Limits and remaining work

API state resets on restart. For linked legacy shows, RSVP updates synchronize the v2 user-ID roster and V1-compatible staff-name array. Admin staff edits resolve back to IDs; unknown or ambiguous names are rejected. MongoDB persistence is implemented for the v2 database; concurrent durable updates still need production load review.

[Event details](v2-native-event-details.md) adds named Going/Not going and expandable pending-response rosters. Legacy attendance maps to stable IDs without allowing placeholder accounts to sign in.
