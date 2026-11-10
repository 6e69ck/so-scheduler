# Legacy invoice URL compatibility

[stated] (2026-11-10) The V1 admin terminal remains active and its existing localized `/{locale}/inv/{hash}` invoice URL must continue serving invoices.
[observed] (2026-11-10) The V1 invoice API lookup checks the V1 collection first and the V2 `invoices` collection afterward; the native app can open the old route when `EXPO_PUBLIC_ADMIN_URL` is configured.

Depends on [event financials](event-financials.md) and [v1 schema extension](v1-schema-extension.md).
