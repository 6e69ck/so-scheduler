# Legacy data copy

[stated] (2026-11-10) The user requested a one-time copy from V1 into the V2 database for compatibility testing while leaving V1 operational.

[observed] (2026-11-10) The import is insert-only, has a completion marker, and does not provide ongoing synchronization. Treat future V1 changes as a separately designed delta/cutover operation; do not reset the marker casually. See [initial copy decision](../../decisions/initial-v1-copy.md), [V1 schema compatibility](v1-schema-extension.md), and [native admin events](../so-hub-app-v2/admin-events.md).
