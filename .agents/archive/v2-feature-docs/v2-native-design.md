# Native app design rules

Status: implemented in the native prototype. Native is the design reference; website back-porting is deferred.

Dependencies: [React Native app](v2-native-app.md), [Profile screen](v2-native-profile.md), [Events calendar](v2-event-calendar.md).

## Layout

- Always show a compact, persistent top bar below the Android/iOS status bar and notch safe area. Use Team Hub on Home, Notifications on Notifications, and Events on Events. The Home avatar opens Profile.
- Keep the top bar outside scrolling content. Respect the bottom safe area for tab navigation.
- Begin Home directly with posts. Do not add greetings, hero banners, metrics, Prototype Data labels, The feed headings, taglines, or duplicate screen titles.
- Use compact cells with 12px padding, 8px gaps, 6px corner radii, and subtle borders. Controls use 4px radii. Keep actionable touch areas at least 44px where practical.
- Post labels such as Event and Info, attendee counts, and priority labels are plain text. Do not wrap them in pills, filled badges, or decorative icon containers.
- Use ordinary app typography: top-bar title 19px, post titles 18px, body text 14px. The event day can remain prominent at 28px. Avoid oversized display headings.

## Palette

Reuse the existing hub/admin Catppuccin Mocha palette. Source: so-hub/src/app/globals.css and so-scheduling/src/app/globals.css. Native tokens live in so-hub-app-v2/src/components/theme.ts.

| Role | Color |
| --- | --- |
| Page/base | #1e1e2e |
| Panels/mantle | #181825 |
| Dark accent text/crust | #11111b |
| Surface/borders | #313244 |
| Text | #cdd6f4 |
| Secondary text | #a6adc8 |
| Mauve accent | #cba6f7 |
| Error | #f38ba8 |

## Calendar

Render the calendar flat across the full page width, without a containing card or redundant Events heading. Scrolling moves it out of view. Releasing a partial drag before 45% of its measured height rebounds to the top; crossing that threshold settles closed. The arrow below the calendar sticks beneath the top bar when closed, points up while open and down while closed, and provides an accessible tap alternative. Details and checks: [Events calendar](v2-event-calendar.md).

## Validation

Run native typecheck and lint. Verify safe-area positioning, profile navigation/back, compact feed labels, and scroll rebound on a physical Android/iOS device. Gesture feel is not established by static checks alone.
