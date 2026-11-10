# Soaring Eagles project context

Updated: 2026-11-09. This is a project handoff: requirements, decisions, implementation state, verification, and remaining work from the conversation.

## Latest update: 2026-11-10

The previous prototype descriptions below are historical where superseded here. Native content now requires an API-validated session and has no local demo fallback: see [native auth](v2-native-auth.md). A project-owned [Metro relay](v2-dev-api-relay.md) forwards /api/v2 through the existing Expo tunnel to the local API. No installed packages are edited. API anonymous/invalid tokens now receive 401, unapproved/insufficient roles receive 403, and demo headers require explicit opt-in. JWT dev secret is process-random if unconfigured; production requires JWT_SECRET.

The one-time legacy copy is completed: 33 raw shows, 16 transactions, 63 invoices, 4 misc records, and 2 inert subscriptions were copied prod→v2; 33 normalized Hub events and 32 non-login pending roster placeholders were added. Original four v2 accounts and all pre-existing v2 records were verified unchanged. Completed migration marker prevents another copy. Actual read-only API verification opened all 33 imported shows and resolved 175 attendance entries; member/private field separation and a legacy invoice hash passed. See [copy report](v2-legacy-import.md). Native admin creation buttons, full-screen event details, RSVP/pending lists, V1-superset show editing, financial transaction controls, and invoice actions are implemented; see [admin features](v2-native-admin-events.md). Website remains unchanged. No package patches/dependency changes were needed for these fixes/features.

## Current direction and latest scope

The goal is a BAND-like member app integrated with the existing Soaring Eagles scheduling and administrative system. The native app is the design reference. The website should eventually mirror the app except for capabilities unavailable on the web.

The user rejected the initial v2 visual design and requested a simple, compact native interface using the colors already established in the original hub and admin portal. Those native changes have been implemented. The user explicitly said: **focus on native today; back-port the design to the website later**. No website changes were made during that redesign.

The latest request is to preserve this context in `.agents/CONTEXT.md`.

## Workspace and infrastructure

- Repository: `/home/nick/code/SoaringEagles`, Bash in WSL, America/Toronto timezone.
- Package manager: pnpm 10.26.2. Node observed during implementation: v25.2.1.
- Monorepo uses pnpm workspaces and Turborepo.
- Existing projects: `so-scheduling` (admin), `so-scheduling-viewer`, `so-hub`, all Next.js 16.1.6 with React 19 and Mongoose 9.
- Existing deployment uses `deploy.sh`, PM2, and Nginx. Admin/viewer/hub use ports 3003/3004/3006 in that script.
- Cloudflare **already proxies the VPS**. Introducing Pages is optional, not necessary to obtain Cloudflare CDN/proxy benefits.
- The intended backend can remain Node/Express on the VPS with MongoDB. The user plans to move away from Next.js.
- The new website is Astro with mainly static output and React islands, Tailwind compatible. The native app is React Native through Expo.
- Workers can connect to MongoDB; a database rewrite is not required just to use Workers. Earlier hosting discussion distinguished external MongoDB from keeping everything inside Cloudflare. No hosting migration was performed.

## Isolation and migration decisions

The existing scheduling system is important and must stay operational while v2 is developed. Build and validate v2 first, then migrate operational data.

Final project names:

| Project | Purpose |
| --- | --- |
| `so-api-v2` | Standalone Express/TypeScript API |
| `so-hub-app-v2` | Expo React Native mobile app |
| `so-hub-site-v2` | Static Astro website with React islands and Tailwind |

The names `so-scheduling-api-v2`, `so-hub-v2`, and `so-hub-v2-mobile` were superseded by the names above. No separate new admin project is planned: admin-only screens will ultimately live in Hub v2.

Production v2 will use a **separate MongoDB database and credentials**, potentially on the existing MongoDB cluster. The current prototype has **no MongoDB connection at all**; it uses in-memory data and bundled samples. Do not point v2 at v1 collections or load v1 production environment files.

Eventual migration should include all operational records: shows, staff, invoices, transactions, settings, and relevant subscriptions. No migration scripts or cutover have been implemented. Mapping name-based staff records to user IDs and retaining historical relationships will need explicit migration work.

## Product requirements and decisions

### Accounts and RBAC

- First release targets both native and web, with native design being refined first.
- Members self-register and await admin approval before accessing member content.
- Admins can access administrative functionality and publish special post types.
- First-release Info and Event publishing is **admins only**.
- Published events are visible to **all approved members**; per-event restricted groups were not selected for v1.
- Users should have records with primary public `id`: an eight-character hexadecimal string.
- Desired profile fields include `displayName`, `fullName`, `description`, `birthdate`, `gender`, `phone`, `pfp`, `creationTime`, and `lastActiveTime`.
- All times should be stored as ISO8601; prototype timestamps use UTC ISO strings.
- The API prototype also includes `username` for mention resolution, `role`, and membership `status`.
- Production credential/login/recovery methods, detailed roles/permissions, profile privacy, and required fields are not fully specified or implemented.

### Home feed and post types

Home is the main feed and the native top bar says **Team Hub**.

- **Event posts:** separate entities from admin shows. They may be linked to admin shows or stand alone for unofficial shows and special events. Linked posts should eventually inherit show details.
- **Info posts:** title, optional description, and body.
- Descriptions/body should support Markdown.
- Attachments: links (attempt embeds when metadata exists), images (full-screen viewer), and videos (viewer/player).
- `@username` should resolve to stable user IDs behind the scenes.
- `@everyone` should produce a high-priority notification to all applicable users.
- Live inheritance/edit synchronization between an admin show and linked Event post remains unspecified and unimplemented. The prototype only stores an optional `sourceShowId`.

### Notifications

- Separate Notifications tab and compact top-bar title.
- Show mentions/pings at higher priority; differentiate new Event and Info post notifications visually.
- All posts should notify members who enable app notifications.
- The app should encourage enabling notifications. Real permission prompts and native/browser push delivery are not implemented in v2.
- In-app notification records currently exist independently of actual push delivery.

### Events

- Compact top bar says **Events**.
- Calendar at the top; event list below with date-led cards, show title, start/end time, and location in a quote-like block.
- Going/No responses; Going joins the roster. Top-right plain text shows `# going`.
- Flat, full-width calendar with scroll-based collapse, threshold rebound, and a pinned up/down arrow immediately under the top bar after collapse.
- Prototype interprets No as an explicit negative RSVP, mutually exclusive with Going. Production roster synchronization is not implemented.

The user was still describing the wider app specification when they requested a prototype. Do not treat the current three-tab prototype as the complete final product specification.

## Implemented prototype

### API: `so-api-v2`

Express 5 and TypeScript. Default port 4100. Seeded in-memory data resets on restart. `NODE_ENV=production` refuses to start because authentication and storage are only demonstrations. Permissive CORS and `x-demo-user-id` are for local prototyping, not secure identity.

Demo identities:

- Member Maya Chen: `4b7e2a10` (default when header omitted).
- Admin Jordan Kim: `a6c301ef`.

Routes:

- `GET /health`
- `GET /api/v2/bootstrap` returns `{currentUser, users, posts, events, notifications}`.
- `GET /api/v2/posts`, `/events`, `/notifications`.
- `POST /api/v2/events/:id/rsvp` with `{response: "going" | "no"}`.
- `PATCH /api/v2/notifications/:id/read`.
- `POST /api/v2/users` with `username`, `displayName`, `fullName`; creates pending account.
- Admin `GET /api/v2/users/pending`.
- Admin `PATCH /api/v2/users/:id/status` with approved/rejected status.
- Admin `POST /api/v2/posts`; Event posts also require event times/location and optional capacity/sourceShowId.

Role/status checks protect demo reads and writes. RSVP validation includes event capacity. Publishing resolves mentions and generates recipient notification records. Eight-character IDs are generated with a uniqueness check in memory.

Limits: no verified sessions/passwords, persistent database, actual push, media upload, link metadata extraction, full show-management UI, invoices, or financial API. Native and web sample datasets are independently bundled and do not necessarily contain identical records. Connecting both to the API gives them the common API data.

### Native: `so-hub-app-v2`

- Expo SDK `~58.0.23`, React `19.3.0`, React Native `0.88.1`.
- Expo Router entry point; routes under `src/app/`.
- `src/app/_layout.tsx`: SafeAreaProvider, HubProvider, light status-bar content, root stack/profile route.
- `src/app/(tabs)/_layout.tsx`: Home, Notifications, Events tabs; persistent custom top bars; safe-area-aware bottom navigation.
- `src/components/top-bar.tsx`: fixed safe-area header, Home avatar/profile action, Profile back action.
- `src/components/theme.ts`: established Catppuccin Mocha tokens.
- `src/components/ui.tsx`: compact common Screen, EventCard, PostCard.
- `src/lib/data.ts`: client types and bundled demo data.
- `src/lib/hub-context.tsx`: optional API bootstrap plus RSVP, with bundled fallback.
- `src/app/profile.tsx`: read-only current-user profile; image or initial, display/full name, optional description, ID, role.
- Notifications distinguish priority and type with plain text and a subtle accent edge. They do not yet support native tap-to-mark-read or post deep links.
- Post body currently removes basic bold markers rather than providing a complete native Markdown renderer; native attachments/viewers remain future work.
- Demo RSVP changes are in memory only and reset when reloaded. API errors are shown on event cards.
- `EXPO_PUBLIC_API_URL` is the API **origin without `/api/v2`**; native app appends `/api/v2/bootstrap`, etc.
- Website and native are deliberately visually out of sync following the user's native-only redesign instruction.

Native design requirements now implemented:

- Always show compact top bar under Android/iOS status/notch safe area: Team Hub, Notifications, Events.
- Home right-side profile image/initial opens Profile.
- Removed greeting, hero/Up Next content, metrics, Prototype Data badge, and The feed heading.
- Removed redundant page headings/taglines from notifications/events.
- Tight cells: 12px padding, 8px gaps, 6px radii; controls 4px radii with useful touch targets.
- Event/Info and attendee counts are plain text, not pills.
- Ordinary typography rather than large display headings; event day stays prominent.
- Theme: base `#1e1e2e`, mantle `#181825`, crust `#11111b`, surface/borders `#313244`, text `#cdd6f4`, muted `#a6adc8`, mauve `#cba6f7`, error `#f38ba8`.
- App configuration uses dark appearance/background.

Native calendar implementation:

- `src/app/(tabs)/events.tsx`: one ScrollView containing flat calendar, sticky arrow, event list. No surrounding calendar card or duplicate Events heading.
- Measured calendar height accommodates varying months; minimum content height permits full collapse even with few/no events.
- `src/lib/calendar-scroll.ts`: threshold is **45%** of measured height. Release before threshold rebounds to offset zero; crossing it snaps to calendar height. Offsets beyond the calendar are unrestricted.
- Drag-end/momentum handlers settle partial calendar positions. Arrow tap expands or collapses, including from deeper in the list.
- Physical device validation is still needed for gesture feel, fling interactions, and safe-area/sticky positioning.

### Website: `so-hub-site-v2`

Astro static output with a React member-workspace island, Tailwind 4, Markdown rendering, Home/Notifications/Events, sample mode, optional API reads/RSVP/notification-read writes, image/video preview modal, and link cards. Uses the **earlier forest/lime design with large headings**; user explicitly deferred updating it until the native design is settled.

`PUBLIC_API_BASE_URL` includes the API path, e.g. `http://localhost:4100/api/v2`. Without configuration (or when unavailable), sample content is used. No real auth, push, uploads, or migration.

## Running v2 only

From repository root:

```sh
pnpm install
pnpm dev:v2
```

The root launcher runs only the three v2 projects with streamed Turbo output. It launches API/site dev tasks and mobile `start:tunnel`. The site defaults to `http://localhost:4100/api/v2`; a supplied `PUBLIC_API_BASE_URL` overrides it. Environment variables pass through, including `EXPO_PUBLIC_API_URL`.

Individual commands:

```sh
pnpm dev:v2:api
PUBLIC_API_BASE_URL=http://localhost:4100/api/v2 pnpm dev:v2:site
pnpm dev:v2:app
```

API: `http://localhost:4100`; site: `http://localhost:4321`; Expo default Metro port: 8081. Do not use root `pnpm dev` to start v2 alone; that is the existing whole-workspace command.

Mobile tunnel script is **`expo start --tunnel ngrok`**. SDK58 default `--tunnel` attempted a signed tunnel and required an Expo login; the explicit ngrok form worked without that login. `@expo/ngrok` is installed locally.

The Expo tunnel carries the app bundle, **not the API**. A phone's localhost is the phone, not WSL. Native API mode requires a separately reachable API origin (preferably HTTPS). Bundled demo mode works without it. Do not publicly expose the demo API as if its header were secure authentication.

The user explicitly requested stopping background work after the first preview. The Expo/API sessions were already absent and the remaining Astro daemon (PID 53823 at the time) was stopped. Ports 4100/4321/8081 were checked clear. No servers were started during the latest native redesign. Old Expo URLs are ephemeral and should not be reused as current previews.

Astro 7 can start a background dev server; `astro dev stop/status/logs` are available if a server remains after a launcher exits. Check process ownership before stopping anything unrelated.

## Verification completed

- Initial API typecheck/build and three integration tests passed.
- Initial Astro check/build passed, zero errors/warnings.
- Initial native Android Metro bundle compilation passed; local website and API health responded successfully.
- Root `pnpm --silent dev:v2 --dry=json` resolved exactly three executable tasks, restricted to v2.
- After the native redesign: `pnpm typecheck` and `pnpm lint` in `so-hub-app-v2` passed.
- Calendar snap tests passed with `node --test tests/calendar-scroll.test.mjs`. Source contains tests for short-drag rebound, crossing the threshold, unrestricted list scrolling, and varying measured calendar heights.
- `.agents` Markdown dependency links were checked and resolved.
- No physical phone/emulator visual or gesture verification was performed during the redesign. Do not claim otherwise.

## Documentation rules and relevant documents

The user requested **a Markdown file in `.agents` for every created feature**, with Markdown links to documents for any features it depends on. Update these as behavior changes. Distinguish prototype behavior from unfinished production features.

Start at [feature index](README.md). Especially relevant:

- [Native design rules](v2-native-design.md) — follow these for future native UI changes.
- [Native app](v2-native-app.md).
- [Profile screen](v2-native-profile.md).
- [Calendar](v2-event-calendar.md).
- [API](v2-api.md), [users/RBAC](v2-users-rbac.md), [feed](v2-post-feed.md), [event posts](v2-event-posts.md), [RSVP](v2-event-rsvp.md).
- [Mentions](v2-mentions.md), [notifications](v2-notifications.md), [admin publishing](v2-admin-publishing.md).
- [Website](v2-astro-website.md), [web media](v2-media.md).
- [WSL tunnel](v2-wsl-tunnel.md), [root development launcher](v2-dev-launcher.md).
- Repository overview: `V2_PROTOTYPE.md`; each new project also has its own README.

`.agents` is protected/read-only in the default execution sandbox. Documentation writes have been made through authorized escalated filesystem calls, using content prepared under `/tmp` and copying to the repository `.agents` directory.

## Working-tree caution

No commits were created in this work. The v2 directories and `.agents` are currently untracked alongside tracked root configuration changes.

The following v1 modifications **already existed before prototype implementation** and were not created for this v2 task. Preserve them:

- `so-hub/messages/en.json`, `so-hub/messages/zh.json`.
- `so-hub/src/components/MobileShell.tsx`.
- `so-hub/src/components/NotificationPromptModal.tsx`.
- `so-hub/src/components/SettingsDrawer.tsx`.
- `so-hub/src/lib/push.ts`, `so-hub/src/lib/pushClient.ts`.
- `so-scheduling/src/lib/push.ts`.

Prototype root edits: new workspace members, v2 scripts, persistent uncached tunnel task in turbo.json, ignore entries for .expo/.astro, new dependency lock entries, and V2_PROTOTYPE.md. Original workspace importer resolutions were restored in the lockfile to avoid changing the existing projects' dependency graphs while adding v2 dependencies.

Three subagents were explicitly requested for API/native/site implementation and completed their tasks. The website agent was briefly asked to mirror the redesign but interrupted after the user narrowed scope; it confirmed no redesign file edits were made. No agent is needed to resume work unless useful and authorized by the user's continuing instructions.

## Remaining work and unresolved decisions

- Continue refining the native app with user feedback; keep the simple design rules.
- Review calendar snap/rebound and safe areas on a real Android/iOS device.
- Back-port the approved native design to Astro later, only when requested.
- Replace demo identity headers with real account authentication and enforce production authorization.
- Implement separate v2 MongoDB persistence with proper uniqueness/concurrency handling.
- Build admin show-management and publishing/approval screens; the prototype currently only has API capability for some of these.
- Define linked show/Event post inheritance, updates, cancellation, and RSVP/roster synchronization.
- Implement native Markdown, mentions editor, attachments/viewers/uploads, link embeds, notification preferences, push permissions, and delivery.
- Define role/profile privacy, user onboarding/login/recovery, event time-zone semantics, and account data validation before production.
- Build and validate migration of v1 operational/financial history after v2 is complete.

The v2 prototype is not a production replacement, and the existing scheduling system remains the operational source until migration is explicitly undertaken.
