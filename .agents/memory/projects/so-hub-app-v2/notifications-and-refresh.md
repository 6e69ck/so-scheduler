# Native notifications and refresh

[stated] (2026-11-10) Home and Notifications support pull-to-refresh, and new posts create API-backed notifications for approved users.
[observed] (2026-11-10) Expo token registration is stored per user in the v2 API; posts are sent through Expo Push Service, and invalid device tokens are removed.
[stated] (2026-11-10) Declining the native notification prompt schedules another in-app prompt seven days later.
[observed] (2026-11-10) Android remote push requires a development build and Expo push credentials; in-app notifications remain available in Expo Go.
[observed] (2026-11-10) Empty notifications display an owl-and-magnifier SVG illustration with friendly empty-state copy.
[observed] (2026-11-10) Expo Go on Android is detected before remote token registration and given a development-build explanation; notification callbacks are passed into the setup component to avoid an import cycle with the Hub context.

Depends on [API users and RBAC](../so-api-v2/users-and-rbac.md) and [shared notifications](../so-hub-v2/notifications.md).

[observed] (2026-11-10) When Expo Go still warned despite checking before token registration, deferring the notifications module import until after the Android Expo Go check avoids loading unsupported remote notification code. Device-alert prompts and listeners are skipped there; in-app notifications remain available.

[observed] (2026-11-10) When warnings persisted with the deprecated `Constants.appOwnership` guard, the guard was switched to Expo's `isRunningInExpoGo()`, matching the notifications package's own warning detection. Physical-device confirmation remains necessary.
