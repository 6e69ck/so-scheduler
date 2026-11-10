# Events calendar

Status: native scroll-collapse implemented; device gesture validation remains required.

Dependencies: [Event posts](v2-event-posts.md), [Event RSVPs](v2-event-rsvp.md).

The native Events view starts with a flat, full-width month calendar directly below the persistent Events top bar. Month arrows navigate dates; today and event dates are marked. Event cards below show date, title, start/end times, location, plain-text going count, and Going/No responses.

The calendar scrolls out of view in the same ScrollView as the list. On release, partial offsets below 45% of its measured height snap back to zero; offsets past that threshold snap to the fully collapsed position. Scrolling beyond the calendar remains unrestricted. A sticky arrow beneath the calendar remains directly below the top bar after collapse. Tapping it collapses or expands the calendar, including when scrolled deep into the list. Calendar height is remeasured across month changes, and minimum scroll content allows collapse even with no events.

Implementation: so-hub-app-v2/src/app/(tabs)/events.tsx and src/lib/calendar-scroll.ts. Four tests in tests/calendar-scroll.test.mjs cover threshold decisions, different calendar heights, overscroll, and unrestricted list scrolling. Run `node --test tests/calendar-scroll.test.mjs` in the mobile project.

Physical Android/iOS verification is still required for fling/rebound feel and sticky positioning. Follow [native design rules](v2-native-design.md). Website behavior remains the earlier prototype until native design is back-ported.
