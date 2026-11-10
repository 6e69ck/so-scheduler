# Admin show editor

[stated] (2026-11-10) Admin show editing should use clear human labels, natural time selection, correct linked-show behavior, and collapsed Date / Time, Billing, Client Contact, Billing Contact, and Price sections.

[observed] (2026-11-10) The native editor presents parent-show linking first, uses a 24-hour hour/minute picker, validates Toronto local times, and locks inherited shared billing/client/price fields for linked children. Schedule and staffing remain separately editable. The API prevents linking a show with transactions, requires a top-level parent, and synchronizes shared fields from parent to children. See [admin event controls](admin-events.md), [V1 schema extension](../so-api-v2/v1-schema-extension.md), and [event financials](../so-api-v2/event-financials.md).

[observed] (2026-11-10) Cancel/reopen resets drafts from the current event/show; surcharge values must match a full numeric or percentage string. API linking checks ledger references stored as either Mongo ObjectIds or strings.
