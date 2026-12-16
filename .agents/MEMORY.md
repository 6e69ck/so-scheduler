# Workspace memory index

Routing only. Consult at most five linked sources for a task; verify repository state before relying on implementation claims. Detailed project/decision facts are provenance-tagged and dated.

## Project features

- **Build warnings** → [Build investigations](memory/projects/workspace/build-warnings.md); trigger words: multiple lockfiles, workspace root, turbopack.root, module.register, registerHooks, DEP0205, Tailwind loader, styled-jsx, style jsx global, TypeScript build, missing outputs, Turbo cache.

- **Shared monorepo environment and R2 setup** → [Shared environment](memory/projects/workspace/shared-environment.md), [root env decision](memory/decisions/shared-root-env.md), and [R2 setup](memory/projects/so-api-v2/r2-setup.md); trigger words: global .env, root .env, env:link, r2:check, bucket, storage credentials.

- **Receipts and accounting** → [Receipt API](memory/projects/so-api-v2/receipts.md) and [native receipts](memory/projects/so-hub-app-v2/receipts.md); trigger words: receipt scan, crop handles, reimbursement, accounting, ledger, disapprove, expense, R2 receipts.

- **Native upload flow** → [Media uploads](memory/projects/so-hub-app-v2/media-uploads.md); trigger words: upload picker, hashing progress, multipart video, cancellation, missing attachment.
- **One complete show editor** → [Shared show editor](memory/projects/so-hub-app-v2/shared-show-editor.md); trigger words: New show parity, same dialog, create/edit, all settings, standalone conversion.
- **Active show and arrival times** → [Active show timing](memory/projects/so-hub-app-v2/active-show-arrival.md); trigger words: Home active show, client contact, maps, 30 minutes, arrivalLeadMinutes, endDate, multi-day.

- **R2 uploads, deduplication, expiry** → [R2 media](memory/projects/so-api-v2/r2-media-uploads.md); trigger words: upload image/video, 5 GB, SHA-256, one hour, missing objects, storage credentials.

- **Shows history and period picker** → [Show history](memory/projects/so-hub-app-v2/show-history-navigation.md); trigger words: eye toggle, past shows, monthly/yearly, period input, full-width show cards.

- **Compact post headers and relative timestamps** → [Post headers](memory/projects/so-hub-app-v2/post-headers.md); trigger words: poster top left, type top right, edited time date, post time, yesterday, 2d ago, no Posted by, attendee photo spacing.

- **Immediate attendee list updates** → [Show details](memory/projects/so-hub-app-v2/event-details.md); trigger words: optimistic roster, Going Not going Pending, clickable attendee row, redundant Profile label, RSVP rollback.

- **User photos and attendee stacks** → [User avatars](memory/projects/so-hub-app-v2/user-avatars.md); trigger words: PFP, author avatar, overlapping photos, first three going, post RSVP at bottom.

- **Home cards edge to edge** → [Home card layout](memory/projects/so-hub-app-v2/home-card-layout.md); trigger words: square cards, no borders, full width, feed padding.

- **Join shows from event posts** → [Post show RSVPs](memory/projects/so-hub-app-v2/post-show-rsvp.md); trigger words: Going, No, feed RSVP, join from post, event post response.

- **Mobile rich post editing** → [Rich post editor](memory/projects/so-hub-app-v2/rich-post-editor.md); trigger words: formatting toolbar, bold, italic, underline, heading, hyperlink, inline image, keyboard editor, full-screen body editor, visual rich text, active formatting, paragraph break, heading menu.

- **Confirmed post deletion** → [Post deletion](memory/projects/so-api-v2/post-deletion.md); trigger words: delete post, remove post, confirmation, linked show preservation.
- **Attachment menu above button** → [Attachment type menu](memory/projects/so-hub-app-v2/attachment-type-menu.md); trigger words: add attachment, Link Image Video, anchored popup.
- **Show reminders and re-notification** → [Show reminders](memory/projects/so-hub-app-v2/show-reminders.md); trigger words: re-notify, show reminder, admin controls, push notification, members with notifications enabled.
- **Legacy approval grouping** → [Management](memory/projects/so-hub-app-v2/account-lifecycle-management.md); trigger words: legacy accounts, waiting for approval, collapsed group.
- **Database connection failure handling** → [API behavior](memory/projects/so-api-v2/connection-failures.md) and [native recovery](memory/projects/so-hub-app-v2/connection-recovery.md); trigger words: Can't reach server, MongoDB unavailable, connection failure, retry session, preserve login.
- **Production-to-V2 read-only sync** → [Prod-to-V2 sync](memory/projects/so-api-v2/prod-to-v2-sync.md); trigger words: prod snapshot, sync-prod-to-v2, read-only export, BSON, verify-legacy-api.
- **MCP connector & OAuth 2.1** → [MCP connector](memory/projects/so-api-v2/mcp-connector.md) and [Hub Settings MCP](memory/projects/so-hub-app-v2/hub-settings-mcp.md); trigger words: MCP, OAuth, ChatGPT, Muse, mcp:setup, Hub Settings, scoped token, audit log.

- **API, auth, schemas, migration, development relay, account lifecycle** → [`so-api-v2`](memory/projects/so-api-v2/README.md); trigger words: Express, Mongo, JWT, schema, V1, Show, invoice, transaction, import, relay, invoice URL, push tokens, profile update, on-demand profile, post editing, username registration, mentions, API routes, architecture summary, inactive, suspended, approval, management users, admin role preservation.
- **Shared Hub product behavior** → [`so-hub-v2`](memory/projects/so-hub-v2/README.md); trigger words: posts, events, RSVP, notifications, mentions, calendar, palette.
- **Native app behavior and UX** → [`so-hub-app-v2`](memory/projects/so-hub-app-v2/README.md); trigger words: Expo, React Native, login flash, attendee profile, N/A RSVP, optimistic RSVP, show selector, Shows, event details, admin controls, profile save, discard edits, gender picker, profile image crop, notification empty state, owl, calendar date jump, invoice link, financial disclosure, YouTube embeds, attachments, design, inactive account, suspended account, Management tab, approval.
- **Astro website** → [`so-hub-site-v2`](memory/projects/so-hub-site-v2/README.md); trigger words: Astro, React islands, website mirror, media, cookie, parseCookie, CommonJS, prerender build.

## Decisions

- **R2 environment separation** → [R2 environments](memory/decisions/r2-environments.md); trigger words: soaringeagles, soaringeagles-dev, development bucket, production bucket.

- **Show arrival default** → [Arrival timing](memory/decisions/show-arrival.md); trigger words: 30 minutes before show, arrival override, zero lead.

- **Show staffing is advisory** → [Staffing target](memory/decisions/advisory-show-staffing.md); trigger words: show full, capacity, RSVP reverted, wanted people, staffing guideline.

- **Separate v2 projects and preserve v1** → [`v2-project-isolation.md`](memory/decisions/v2-project-isolation.md); trigger words: v1, v2, migrate, break, preserve.
- **V2 schema extends V1** → [`v2-schema-compatibility.md`](memory/decisions/v2-schema-compatibility.md); trigger words: schema, V1 Event, Show, compatibility.
- **Native-first design; website back-port later** → [`native-first.md`](memory/decisions/native-first.md); trigger words: native, website, back-port, design.
- **Initial one-time V1 data copy** → [`initial-v1-copy.md`](memory/decisions/initial-v1-copy.md); trigger words: import, migration, prod, v2 database.
- **Account lifecycle states** → [`account-lifecycle.md`](memory/decisions/account-lifecycle.md); trigger words: inactive, active, suspended, registration approval, team membership.
- **Administrator role persistence** → [Admin role policy](memory/decisions/admin-role-persistence.md); trigger words: admins stay admins, role demotion, profile save role, stale access form, administrator downgrade.

## Active context and logs

- **Expo Go notification warnings** → [Native notifications](memory/projects/so-hub-app-v2/notifications-and-refresh.md); trigger words: lazy module import, remote push unavailable, Expo Go.

- Current task context: [`active.md`](memory/context/active.md).
- Daily log: [`2026-11-10.md`](memory/2026-11-10.md).
- Frozen pre-reorganization docs and context: [`archive`](archive/).
