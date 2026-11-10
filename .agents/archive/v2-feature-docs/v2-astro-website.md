# Astro website

Status: prototype.

Dependencies: [Home post feed](v2-post-feed.md), [Events calendar](v2-event-calendar.md), [Notifications](v2-notifications.md), [Website post Markdown and attachments](v2-media.md)

so-hub-site-v2 uses a static Astro shell, Tailwind CSS, and a hydrated React island for member interactions. Run `pnpm dev:v2:site`; build with `pnpm --filter so-hub-site-v2 build`. PUBLIC_API_BASE_URL selects the optional backend, including the /api/v2 suffix; sample mode works without it.

## Limits and remaining work

The website is a local prototype, not a published Cloudflare deployment. See its README for API configuration and client-specific behavior.
