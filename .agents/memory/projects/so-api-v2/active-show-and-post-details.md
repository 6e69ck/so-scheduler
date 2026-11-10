# Active show and post detail endpoints

[observed] (2026-11-10) Approved users can fetch one post through `GET /api/v2/posts/:id`; the handler checks approval and returns 404 for missing posts. See [API foundation](api-foundation.md), [feed and post behavior](../so-hub-v2/feed-and-posts.md), and [native post details](../so-hub-app-v2/post-details-and-active-show.md).

[observed] (2026-11-10) `GET /api/v2/active-show` returns the current Toronto-day scheduling show only when the requesting member matches its assigned staff or V2 RSVP identity. The response is limited to operational show fields and excludes billing prices. See [V1 schema extension](v1-schema-extension.md) and [native post details and active show](../so-hub-app-v2/post-details-and-active-show.md).
