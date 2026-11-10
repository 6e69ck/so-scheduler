# V1 schema compatibility

[stated] (2026-11-10) V2 schemas must extend the V1 schemas to preserve compatibility during migration.

[observed] (2026-11-10) V1 calls the scheduling document `Event`; V2 calls the scheduling copy `Show` and stores it separately from normalized Hub events. The V2 scheduling schema retains V1 fields and adds V2 roster/link metadata. Transactions, invoices, and misc records retain their V1 shapes; raw imported BSON is handled without recasting. See [schema compatibility decision](../../decisions/v2-schema-compatibility.md), [legacy copy](legacy-copy.md), and [Hub Event posts](../so-hub-v2/event-posts.md).
