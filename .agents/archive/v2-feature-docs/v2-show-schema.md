# V1-compatible show schema extension

Status: implemented.

Dependencies: [API foundation](v2-api.md), [One-time legacy copy](v2-legacy-import.md), [Event posts](v2-event-posts.md).

V1 names its scheduling document `Event`; V2 calls the scheduling record `Show` and stores it in `shows` so the Hub-facing normalized records can use `events`. V2 ShowSchema mirrors the V1 Event field definitions and defaults, keeps `strict: false`, and adds optional `v2EventId`, `v2GoingUserIds`, and `v2NoUserIds`. It preserves original `_id`, dates, client/company/contact and billing data, notes/status/sales association, price/surcharges, staff/gear/needed people, event number/link, publish fields, timestamps, and unknown legacy fields. V2 Transaction, Invoice, and Misc schemas likewise extend the V1 contracts. Imported transaction/invoice/misc documents are read using the MongoDB driver so BSON remains untouched; V2 invoice `shortHash` is optional for old invoices that lack it.

Hub Event and Post records remain separate. An Event.sourceShowId references the original show ID. Member event projections expose only member-facing event fields; administrative/financial fields are sent only after server-side admin checks. User directories and attendance lists use public roster fields for ordinary members.

Show edits synchronize normalized Event title, dates, location, and capacity. Event edits synchronize corresponding Show aliases. Creating a linked Event inherits Show details without overwriting them with request defaults. Linked shows retain shared-field/financial relationships. New unlinked show numbers use the v2 misc counter seq, above existing show numbers; linked shows inherit the parent number. All writes target v2.

The original BSON date representations are retained for raw V1 compatibility; API JSON serializes them as ISO8601. Normalized Hub startsAt/endsAt are UTC ISO strings derived from Toronto local show times. Staff name arrays remain available while v2 RSVP identity is tracked by user IDs. Admin staff edits resolve names to unambiguous roster IDs, and Hub RSVP changes synchronize back to the legacy staff array while preserving existing spellings. Unknown or ambiguous staff names are rejected.
