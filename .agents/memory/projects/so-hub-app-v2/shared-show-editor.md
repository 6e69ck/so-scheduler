# Shared native show editor

[stated] (2026-11-10) Every native show creation/editing entry point must reuse the same full page/dialog and field definitions, so New show has parity with editing and schema changes require fewer edits.

[observed] (2026-11-10) `ShowEditorModal` owns show fields and presentation. `CreateEventModal` delegates to it, show details opens it through admin controls, and Home post composition creates/selects shows through it instead of maintaining a separate partial show form.

[observed] (2026-11-10) Fields include parent linking, scheduling and arrival times, optional end date, staffing, gear, client/billing contacts, price/surcharges, private notes, public description, Hub visibility, and publication controls. Date/Time, Billing/Contact, Client Contact, and Price remain collapsed initially.

[observed] (2026-11-10) Editing a standalone Hub show creates a scheduling-backed record to store full settings while preserving registered and legacy Going/No responses and multi-day end dates. Subsequent unrelated edits retain existing RSVP identities.

[observed] (2026-11-10) Depends on [admin show editing](admin-show-editor.md), [event details](event-details.md), [V1 schema extension](../so-api-v2/v1-schema-extension.md), and [arrival behavior](active-show-arrival.md).
