# Native profile

[stated] (2026-11-10) The Home top-bar profile picture opens the profile page.

~~[observed] (2026-11-10) The current profile view is read-only; editing and image upload are not part of the prototype.~~ superseded 2026-11-10
[observed] (2026-11-10) Profile editing supports display name, full name, description, birthdate, gender, phone, and profile image; email and member ID remain read-only.
[observed] (2026-11-10) Image selection skips the picker crop confirmation and center-crops/resizes the chosen image to 512 px before upload.
[observed] (2026-11-10) Dirty profile edits use a floating save button and prompt before discard through the Cancel action or navigation.
[observed] (2026-11-10) Cancel, Sign Out, and navigation are blocked or confirmed while edits are dirty; Cancel and Sign Out are disabled during profile writes.
[observed] (2026-11-10) Batch directory data omits profile images; opening a member profile fetches that person's public profile and image on demand.

Depends on [profile editing](profile-editing.md), [API users and RBAC](../so-api-v2/users-and-rbac.md), and [users/profile API](../so-api-v2/post-editing-and-profile.md).
