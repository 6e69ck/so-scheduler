# Active show and arrival timing

[stated] (2026-11-10) Home prominently displays the active show with client contact, location and a quick map/GPS action, show timing, and arrival timing. Arrival is 30 minutes before the show unless overridden in show settings.

[observed] (2026-11-10) All active team members can see the selected operational show without an RSVP requirement. Home refreshes active-show data on focus, foregrounding, and every minute while focused. Private scheduling notes and financial fields are not included in the member response.

[observed] (2026-11-10) `arrivalLeadMinutes` accepts null/omission for 30, or a whole number from 0 to 1440. V1 and V2 show editors expose the setting; zero means arriving at show start. Explicit optional `endDate` preserves multi-day shows, including during standalone conversion and linked synchronization.

[observed] (2026-11-10) Active selection uses Toronto dates, selects an underway arrival/show window before later same-day shows, handles overnight/cross-midnight arrivals, and suppresses draft-linked source shows from member fallback results.

[observed] (2026-11-10) Depends on [active-show API](../so-api-v2/active-show-and-post-details.md), [shared show editor](shared-show-editor.md), and [show schema compatibility](../so-api-v2/v1-schema-extension.md).
