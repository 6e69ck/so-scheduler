# One-time legacy data copy

Status: completed and verified on 2026-11-10.

Dependencies: [API foundation](v2-api.md), [V1-compatible show schema](v2-show-schema.md), [Users and RBAC](v2-users-rbac.md).

Source database prod was read only. Target database is v2, using V2_MONGODB_URI when supplied or the existing MongoDB cluster with dbName forced to v2. Existing v2 users/events/posts/notifications were preserved and verified unchanged.

| Source | V2 destination | Copied records |
| --- | --- | --- |
| events | shows (raw V1-compatible records) | 33 |
| transactions | transactions | 16 |
| invoices | invoices | 63 |
| misc | misc | 4 |
| pushsubscriptions | pushsubscriptions (inert records, no sends) | 2 |

Also inserted 33 normalized Hub events linked by sourceShowId, alongside the three existing v2 seed events. All raw source fields, BSON IDs, timestamps, invoice hashes, financial event references, and linked-show references were retained. No source relationships were orphaned in preflight.

Legacy staff/config names resolve case/whitespace-insensitively to unique existing v2 names where possible. Unmatched names produced 32 pending non-login roster placeholders with no usable password. The original four v2 accounts remain unchanged. These placeholders retain historic attendance without granting authentication. Name matching is a test-data compatibility assumption; real account claiming and identity review remain future migration work.

Raw show notes stay admin-only, not public event descriptions. Legacy date is treated as a calendar day with Toronto wall-clock start/end times; normalized event timestamps are UTC ISO8601, with DST and overnight handling. Confirmed/Completed or explicitly published shows map to member-visible events, matching the old Hub's status-based visibility; other statuses remain drafts. The copy did not publish Home posts or send notifications.

Source scripts: so-api-v2/scripts/import-legacy.ts, legacy-mapping.ts, inspect-legacy.ts, verify-legacy-api.ts. Default import is dry-run. `--apply` performs insert-only upserts after preflight. A completed v2 migrations marker with _id v1-prod-initial-copy-v1 prevents another copy. Re-running after completion was verified to report alreadyCompleted without writes. No scheduled/delta synchronization is installed; later v1 changes require a separately designed cutover/delta migration.

Run from root:

```sh
pnpm --filter so-api-v2 exec tsx scripts/import-legacy.ts
pnpm --filter so-api-v2 exec tsx scripts/verify-legacy-api.ts
pnpm --filter so-api-v2 exec tsc -p tsconfig.migrations.json
```

Actual Mongo/API read-only verification opened all 33 copied shows, resolved 175 attendance entries, confirmed member/admin field separation, and read a legacy invoice by hash. The temporary verification server was closed. Mapping tests cover DST, overnight duration, stable IDs, private notes, draft status, and malformed inputs. Do not reset the completed marker to copy again casually.
