# Event posts

Status: prototype.

Dependencies: [V2 API foundation](v2-api.md), [Users and RBAC](v2-users-rbac.md)

An admin can create a standalone Event post or provide sourceShowId for a future linked show. Event data includes startsAt, endsAt, location, capacity, published status, and attendee IDs. Events require valid ISO8601 start/end timestamps with end after start.

## Limits and remaining work

sourceShowId is a reference placeholder: live inheritance and synchronization with admin shows are not implemented. V1 is never queried.
