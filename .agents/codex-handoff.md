# Codex handoff — 2026-12-11

## Goal and current task

Build a BAND-style team Hub integrated with existing scheduling, using `so-api-v2` (Express/MongoDB), `so-hub-app-v2` (React Native/Expo), and `so-hub-site-v2` (Astro static pages with React islands). Preserve the operational V1 scheduling/admin terminal and invoice URLs. Native app work takes priority; back-port to the website later.

Latest unfinished requests, in order:
1. Verify backward compatibility and copy **all current production data into the testing database, with production strictly READ ONLY**.
2. Add an MCP connector allowing agents such as ChatGPT and Muse to CRUD shows/events and create/read invoices, with an admin-only Hub Settings entry and a simple setup script.
3. This handoff was requested before either of those tasks was completed.

## Standing decisions and constraints

- Read [MEMORY.md](MEMORY.md) first; follow root `AGENTS.md`. Feature documents belong in `.agents/memory/projects/<project>/`, with dependency links. Project/decision facts need provenance tags; supersede rather than erase history. Never record secrets.
- V2 schemas extend V1. Preserve legacy BSON types, financial fields, invoice hashes/snapshots, linked shows, and unknown legacy fields. V1 Hub/viewer may be retired; **V1 admin stays**. Preserve `/{locale}/inv/{hash}` invoice access.
- API remains on VPS behind Cloudflare. Expo in WSL uses a tunnel. Root `pnpm dev:v2` runs the V2 projects; individual `dev:v2:api`, `dev:v2:app`, and `dev:v2:site` scripts are available. Do not leave background services running without need.
- One ignored root `.env` is shared through project symlinks. Never print or commit credentials. Packages may be installed/removed if critical functionality remains intact.
- Commit milestones without sweeping unrelated changes into commits. Latest requested review policy is **one round with two subagents**, superseding five rounds.
- UI: compact mobile-first design, established Hub/admin palette, safe-area top bars, SVG icons, circular action/save buttons, square edge-to-edge feed/show cards, restrained headings and padding.

## Implemented work carried forward

These summarize earlier work; inspect live code and test before claiming current correctness.

- Authentication/RBAC, username registration, approval lifecycle, admin Management tab, editable profiles/photos, and session recovery. Inactive/suspended accounts cannot use member features; unapproved accounts are excluded from pending show responses. Legacy approval entries are grouped.
- `nickly88@pm.me` must remain an administrator. Profile-save allowlists exclude role/status. Access changes use a separate admin endpoint with concurrency protection; role-persistence safeguards are general, not an account-specific hard-coded exception. Connection failures preserve sessions and show “Can't reach server”.
- Home info/event posts, full-screen details, editing/deletion confirmation, mentions, notifications, attachment menus, image/video uploads and YouTube embeds. Compact author/type headers, relative timestamps, short/faded previews with newlines, and attendee photo stacks.
- Going/No from event posts and show details; optimistic button/roster updates with rollback. Staffing targets are advisory, never RSVP capacity limits. Attendee rows open profiles; legacy non-account attendees show N/A.
- One shared show create/edit dialog with complete settings, collapsed categories, combined Billing/Billing Contact, material date/time controls, linked-show selection, history/month/year navigation, collapsing calendar/date jumps, and prominent active-show information. Arrival defaults to 30 minutes before start, with an optional override.
- Rich full-screen post editor: visual formatting saved as Markdown, keyboard toolbar, selection formatting indicators, compact line breaks, explicit paragraph breaks, one heading popup, links and inline images.
- Notifications/pull-to-refresh, weekly setup reminder, empty-state owl, and Expo Go limitations handled. Android Expo Go cannot receive remote push; a development build is required for that capability.
- Receipts/accounting: user Upload/Reimbursements views; four-corner document crop; private R2 receipt images; receipt metadata and CAD-cent amounts; admin users/receipts lists, filters, amendments/reassignment/disapproval, audit/concurrency controls. Ledger is intentionally a placeholder. Reimbursement history exists; payment initiation/recording remains unresolved.
- Optional receipt-image extraction adapter exists, but AI configuration/consent/provider remains unresolved. Suggestions require review.

## Environment and storage

- Production R2 bucket: `soaringeagles`; development: `soaringeagles-dev` (created). Credentials were supplied in root `.env`. Earlier signed development PUT/GET/DELETE probe passed and removed its object; production bucket check was read-only. Recheck configuration rather than exposing values.
- Development uses separate upload bookkeeping (`mediaUploads_dev`, `receiptUploads_dev`) to isolate cleanup from production. Receipt business documents use `receipts`.
- General uploads: maximum 5 GiB, multipart upload, client SHA-256 deduplication, one-hour abandoned-upload retention, retained references for attached files, missing-object handling. Receipt objects use `receipts/<user-id>/<uuid>.jpg`. Profile photos currently use MongoDB/base64 rather than R2.
- `pnpm r2:check` checks access; `pnpm r2:check -- --probe` performs a development upload/read/delete probe. Restart the root development command after `.env` changes because its parent process retains environment values.

## Production import: actual progress and risks

**No new import, target backup, importer changes, or MCP implementation has been performed in the current task.** Only source inspection and a read-only database inventory were completed.

Native MongoDB clients were used without importing application models. Observed commands were only `listCollections`, `find`, and `aggregate`; clients were closed.

| Collection | Production count | Testing/V2 counterpart count |
| --- | ---: | ---: |
| events | 35 | shows: 33; normalized events: 36 |
| transactions | 16 | 16 |
| invoices | 67 | 64 |
| misc | 4 | 4 |
| pushsubscriptions | 2 | 2 |

Production had exactly these five collections, with no users collection. V2 additionally contained users (37), posts (5), notifications (9), pushTokens (0), and migrations (1). This inventory is a point-in-time observation, not a completed compatibility check.

- Existing `so-api-v2/scripts/import-legacy.ts` uses completed marker `v1-prod-initial-copy-v1` and insert-only semantics. Re-running it normally does nothing; it will not refresh stale imported records. Do not simply delete its marker or reset V2.
- Existing mapping copies production `events` to raw V2 `shows` and generates normalized Hub events/placeholders. Review optional `endDate` and `arrivalLeadMinutes` handling; current legacy mapping does not propagate them.
- Existing `verify-legacy-api.ts` has outdated assumptions/counts. Importing `createApp()` can start storage cleanup and initialize models/indexes, so it is unsuitable as proof of zero writes.
- Root environment currently has `MONGODB_URI` and `VIEWER_MONGODB_URI`; no dedicated read-only production URI was found. Do not create a production read-only user as part of this task: that itself would write to production. Enforce a source-only reader and command auditing; prefer restricted credentials if supplied.

## Main files and documentation touched previously

This is a navigation list, not a claim that every listed change belongs to the current task.

- API: `so-api-v2/src/{app,db,auth,admin-routes,types,media-routes,media-store,receipt-routes,receipt-analysis}.ts` and related tests.
- Migration: `so-api-v2/scripts/{import-legacy,legacy-mapping,inspect-legacy,verify-legacy-api}.ts` (existing; not changed in the current import task).
- Native: `so-hub-app-v2/src/app/` tab/detail/profile/accounting routes; shared show editor, post composer/editor, `post-body-editor.tsx`, `visual-post-document.ts`, `markdown-toolbar.tsx`, `post-header.tsx`, receipt components; API/session/Hub-context/upload libraries.
- Shared configuration: `scripts/{root-env,with-root-env,link-root-env,dev-v2,r2-config}.cjs`, package scripts, Turbo configuration, project environment links, V1 Next environment loaders.
- V1 invoice compatibility: `so-scheduling/src/app/[locale]/inv/[hash]/page.tsx` and `invoice/[id]/page.tsx`.
- References: root `ENVIRONMENT.md`; `so-api-v2/{API_ROUTES_AND_ARCHITECTURE,R2_SETUP,RECEIPTS}.md`; linked feature/decision files in `.agents/MEMORY.md`.
- Useful milestone commits: `de559ab` role persistence; `fa5ed6f` compact rich editor; `e0e582a` receipt API; `8dfd79e` native accounting; `2d2e562` shared environment; `966320c` R2 environment separation.

The working tree already contains many uncommitted changes across `.agents`, V2 API/native, V1 Hub, and V1 scheduling. Untracked files include `V2_PROTOTYPE.md`, a gender picker, and show-reminder memory. Run `git status --short`; preserve all existing work and stage only deliberate task changes.

## Blockers and exact next steps

1. Inspect current git state, memory links, migration scripts, schemas, and environment variable **names**. Do not expose secrets. No development services need starting just to inspect data.
2. Implement a guarded native-driver export of **all** production collections with command auditing and no source write capability/models. Save a private BSON-preserving snapshot, then close the source connection before target writes. Ensure source and target namespaces differ.
3. Back up the testing database before changing it. Prepare a dry-run merge that preserves V2-only users/admin roles, posts, receipts, RSVP state, local edits, and schema extensions. Map source events to shows; preserve all financial documents, BSON types, identifiers, hashes, counters, and unknown fields. Resolve collision/ownership policy explicitly in code.
4. Test the importer/mapping, then perform writes **only to testing/V2**. Reconcile missing and stale legacy records and normalized events without resetting existing V2 data. Production must receive no updates, deletes, index creation, or migration metadata.
5. Compare source snapshot against imported legacy fields, validate references/date conversion/invoice compatibility, and verify existing V2 users/admins and application data were preserved. Report source command audit and remaining compatibility gaps; do not claim success before this is complete.
6. Implement MCP using current official protocol/client documentation. Add scoped, revocable admin credentials/authentication, RBAC checks, auditability, show CRUD, invoice create/read, admin Settings access, and a setup script. Default development integration to V2/testing. Confirm Muse-specific client expectations when needed; ChatGPT remote-connector setup may require more than a local installation script.
7. Run appropriate checks and one review round with two subagents; address findings. Update feature links/API and architecture documentation, and commit focused milestones.

Earlier API/native typechecks and storage tests passed, including 24 configuration/storage/receipt tests around the R2 work. These are historical checks, not validation of the unfinished import/MCP tasks. Actual-device behavior and production rollout still require verification. The public Astro contact-form email backend was also not identified conclusively; no test email was sent.
