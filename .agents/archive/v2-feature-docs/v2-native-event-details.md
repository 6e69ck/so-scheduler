# Native full-screen Event details

Status: implemented.

Dependencies: [React Native app](v2-native-app.md), [Native API access gate](v2-native-auth.md), [Event RSVPs](v2-event-rsvp.md), [V1-compatible show schema](v2-show-schema.md).

Tapping an Event card opens the root Expo Router event/[id] route as a full-screen modal. The compact safe-area top bar says Event details with a left back button; tab navigation is not shown inside the detail modal.

Details are fetched from GET /api/v2/events/:id rather than inferred from a locally cached card. Members see title, date/time, location, public description, Going/No controls, named Going/Not going lists, and an initially collapsed Pending response count that expands to the full list. Pending is computed from eligible approved members who have not answered. Historic roster placeholders already assigned to an event can appear by public display name without having login access.

RSVP updates the shared event list through the API and refreshes details/rosters. Load failures show an error and Retry. Request serial checks discard stale detail loads. Private client, billing, notes, and finances are omitted by the server for members, not merely hidden by the native UI.

Administrators additionally see the [native admin controls](v2-native-admin-events.md). API privacy and real imported Mongo records were verified. Physical device navigation/gesture review remains useful; no physical-device verification is claimed.
