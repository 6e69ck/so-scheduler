# Native API session gate

[stated] (2026-11-10) The app must not show Home or protected data before the user is authenticated and approved.

[observed] (2026-11-10) No token shows sign-in without bootstrap; a stored token does not authorize content until an authenticated bootstrap succeeds. Network errors show retry/error state without protected content, and there is no local demo fallback. See [API foundation](../so-api-v2/api-foundation.md) and [development relay](../so-api-v2/development-api-relay.md).

[observed] (2026-11-10) Registration name placeholder is `Name`; login and registration password inputs explicitly enable secure entry, disable capitalization/autocorrect, and use password autofill content types.

~~[stated] (2026-11-10) The app must not show Home or protected data before the user is authenticated and approved.~~ superseded 2026-11-10

[stated] (2026-11-10) The app must not show member data until access is authenticated and active; inactive and suspended accounts receive dedicated restricted screens. See [account lifecycle and Management](account-lifecycle-management.md).
