# Account lifecycle states

[stated] (2026-11-10) New registrations start as `inactive` and receive no team data until an administrator activates them.

[stated] (2026-11-10) Administrators can set accounts to `active`, `inactive`, or `suspended`; suspended accounts represent people who have left the team.

[observed] (2026-11-10) Legacy `approved`, `pending`, and `rejected` values map to `active`, `inactive`, and `suspended` at the API boundary so V1-derived records remain readable.

[observed] (2026-11-10) See [API lifecycle implementation](../projects/so-api-v2/account-lifecycle-management.md) and [native lifecycle screens](../projects/so-hub-app-v2/account-lifecycle-management.md).
