# Show details and attendee roster

[stated] (2026-11-10) Users can open a show from the Shows list to see details and RSVP.
[stated] (2026-11-10) Tapping a show opens full-screen details with a compact back header. Members see its name, date, location, description, Going/No controls, response lists, and expandable pending responses; admins see scheduling administration information and actions.
[observed] (2026-11-10) Attendee roster entries that do not resolve to a Hub account remain visible as legacy entries and open a profile screen showing Profile: N/A.
[observed] (2026-11-10) Registered roster entries open a member profile; profile details are loaded on demand and member visibility comes from the authenticated event-details response.
[observed] (2026-11-10) RSVP buttons update locally before the API responds and revert with an inline error notice if the request fails.
[stated] (2026-11-10) Unselected Going and No responses use the neutral outline; selected No uses the theme red.
[observed] (2026-11-10) API performs the member/admin projection so private scheduling and financial fields are not merely hidden in the UI.

Depends on [event RSVP data](../so-hub-v2/event-rsvps.md) and [API users and RBAC](../so-api-v2/users-and-rbac.md).
