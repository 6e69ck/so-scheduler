# Registration usernames and mention picker

[stated] (2026-11-10) New users choose a username during registration; post composition supports `@username` mentions with a candidate list matched by username or display name.
[observed] (2026-11-10) The composer inserts the selected user's username, and the API resolves it to the user's stable ID. `@everyone` appears as a candidate.

Depends on [API users and RBAC](../so-api-v2/users-and-rbac.md), [shared mentions](../so-hub-v2/mentions.md), and [native post details](post-details-and-active-show.md).
