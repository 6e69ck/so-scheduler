# React Native app

Status: v2 development app.

Dependencies: [Home feed](v2-post-feed.md), [Events calendar](v2-event-calendar.md), [Notifications](v2-notifications.md), [Native API session gate](v2-native-auth.md), [Development API relay](v2-dev-api-relay.md).

so-hub-app-v2 uses Expo SDK 58, React Native, and Expo Router. Native design follows the [compact design rules](v2-native-design.md), with a persistent safe-area top bar and [profile screen](v2-native-profile.md). Website back-porting is deferred.

Protected content is fetched from the API only after session validation. Native bundled sample/fallback data has been removed. Development can use the API through the existing Expo tunnel via the project-owned Metro relay. An explicit EXPO_PUBLIC_API_URL origin overrides that path and is required for production builds. Login/register, publishing, and RSVP are API operations. Backend memory mode is distinct from native behavior.

Native push delivery, richer media features, and complete production controls remain unfinished. See the mobile README for commands and validation.

New native features: [full-screen Event details](v2-native-event-details.md), [administrator creation and editing controls](v2-native-admin-events.md), and [legacy-data compatibility](v2-legacy-import.md).
