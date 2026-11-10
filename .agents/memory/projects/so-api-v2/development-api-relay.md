# Development API relay

[stated] (2026-11-10) The app is developed in WSL and Expo Go must be run through a tunnel.

[observed] (2026-11-10) The project-owned Metro relay carries `/api/v2` calls through the Expo tunnel to the local API; physical-device `localhost` points to the device. This relay is development-only. See [native session gate](../so-hub-app-v2/native-session-gate.md).
