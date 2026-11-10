# Event financial records and invoices

Status: implemented for event administration and legacy data testing.

Dependencies: [V1-compatible show schema](v2-show-schema.md), [One-time legacy copy](v2-legacy-import.md), [Users and RBAC](v2-users-rbac.md).

Admin event details include linked transactions and invoices; linked child shows resolve the parent's financial records. Bearer-admin endpoints support transaction listing/read/create/update/delete and invoice generation/list/read. Raw copied invoice/transaction fields and IDs remain intact. New records preserve V1 field shapes; show counters stay in misc.seq.

Invoice hash views are available at /api/v2/invoices/public/:hash and /api/v2/invoices/public/:hash/view. The unguessable hash acts as the share token; projection excludes private internal notes and unrelated records, HTML is escaped, and old hashes lacking a shortHash still work. New invoices return a public URL for native open/share. Invoice snapshots combine linked show names. Current public invoice amount rules must match the existing v1 hash renderer (25%/75% of total including surcharges; custom totals/line items), while the admin ledger remaining balance reflects payments actually received.

The v2 copy is for testing compatibility. Production payment integrations and native push are not implemented. Existing printed v1 URLs still refer to the original site; this import does not rewrite external links or migrate the live domain.
