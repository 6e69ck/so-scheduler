# Active show and post detail endpoints

[observed] (2026-11-10) Approved users can fetch one post through `GET /api/v2/posts/:id`; the handler checks approval and returns 404 for missing posts. See [API foundation](api-foundation.md), [feed and post behavior](../so-hub-v2/feed-and-posts.md), and [native post details](../so-hub-app-v2/post-details-and-active-show.md).

~~[observed] (2026-11-10) `GET /api/v2/active-show` returns the current Toronto-day scheduling show only when the requesting member matches a V2 assigned user ID or a uniquely matched legacy staff alias. The response is limited to operational fields and excludes billing prices.~~ superseded 2026-11-10

[stated] (2026-11-10) Team members must see the active show's operational details on Home without needing to be assigned first. See [active show and arrival timing](../so-hub-app-v2/active-show-arrival.md).

[observed] (2026-11-10) The show-link transaction guard checks both ObjectId and string `eventId` representations to protect legacy ledger entries. Linked child shared fields are inherited from the top-level parent. See [event financials](event-financials.md) and [admin show editor](../so-hub-app-v2/admin-show-editor.md).
