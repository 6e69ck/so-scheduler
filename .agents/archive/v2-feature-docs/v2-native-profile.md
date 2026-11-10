# Native profile screen

Status: read-only prototype.

Dependencies: [Users and RBAC](v2-users-rbac.md), [React Native app](v2-native-app.md).

The avatar on the Team Hub top bar opens the Expo Router /profile route. It displays the current user's profile image when present, otherwise an initial avatar, plus display name, full name, optional description, member ID, and role. A compact Profile header has a back control. Data comes from the existing Hub context, including the API bootstrap when configured.

Profile editing, image upload, and production authentication remain future work. No account data is modified by opening the screen. Follow [native design rules](v2-native-design.md).
