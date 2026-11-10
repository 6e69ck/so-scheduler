# One-time V1 data copy

[stated] (2026-11-10) Copy API/V1 data once into the V2 database to test on old data and check reverse compatibility, without disrupting the operational V1 service.

[observed] (2026-11-10) The current importer is guarded by a completion marker and does not sync later source changes. Verify database state live; do not repeat the apply operation casually. See [legacy copy](../projects/so-api-v2/legacy-copy.md) and [schema extension](../projects/so-api-v2/v1-schema-extension.md).
