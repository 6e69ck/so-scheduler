# Astro website

[stated] (2026-11-10) The website is planned in Astro with mostly static pages and React islands; it should mirror the native app except for capabilities unavailable on web.

[stated] (2026-11-10) Website redesign was deferred while native design is refined; back-port only when requested. See [native-first decision](../../decisions/native-first.md) and [shared feed](../so-hub-v2/feed-and-posts.md).

[observed] (2026-12-16) When production prerender output resolved `cookie` to an older CommonJS copy at the project root, Astro failed with `Named export parseCookie not found`; an isolated fixture reproduced the failure and passed after bundling Astro's cookie dependency for prerender/SSR. Preserve this reproduction when investigating root-build dependency resolution.
