# On-demand member profiles

[observed] (2026-11-10) Bootstrap directory records omit profile-image data so image blobs do not multiply across every authenticated request.
[observed] (2026-11-10) `GET /api/v2/users/:id/profile` returns a single safe profile to approved users and permits admins to view pending-user profiles; the response omits email, phone, and birthdate.
[observed] (2026-11-10) Member event-roster records omit profile images, and unapproved accounts are masked as N/A for non-admin viewers.

Depends on [users and RBAC](users-and-rbac.md) and [native attendee profiles](../so-hub-app-v2/event-details.md).
