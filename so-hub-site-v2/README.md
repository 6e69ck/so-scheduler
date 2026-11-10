# Soaring Eagles Hub V2 — website prototype

Static Astro site with Tailwind 4 and a React island for the interactive member workspace. It is independent of the production Next.js apps.

## Run

From the monorepo root, install dependencies with `pnpm install`, then `pnpm --filter so-hub-site-v2 dev`. Open `http://localhost:4321`.

The site works with bundled sample data. To connect it to the prototype API, set `PUBLIC_API_BASE_URL=http://localhost:4100/api/v2` when starting the web dev server. The API is only for local prototyping and has no production authentication or persistence.

## Prototype scope

Home, Notifications, and Events tabs; linked and standalone event posts; info posts; responsive cards; a collapsible calendar; and RSVP interactions. No real account login, upload, push notification, or data migration is performed here.
