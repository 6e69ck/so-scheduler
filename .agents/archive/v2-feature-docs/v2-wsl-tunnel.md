# WSL Expo tunnel

Status: implemented development workflow.

Dependencies: [React Native app](v2-native-app.md), [Development API relay](v2-dev-api-relay.md).

Run pnpm dev:v2:app or the root pnpm dev:v2 launcher. The local Expo CLI uses `expo start --tunnel ngrok` and prints an Expo Go URL/QR code. Both devices need internet access.

The project's Metro middleware now relays /api/v2 requests to the API inside WSL, so the same tunnel can carry API requests as well as app bundles. Remove the physical-phone localhost:4100 API override to use automatic Metro-origin selection. Keep the API running on port 4100 (or configure SO_V2_API_PORT). Restart Expo after config/env changes and reload the app.

Production uses an explicit HTTPS API origin. This relay configuration belongs to the project and does not modify installed packages.
