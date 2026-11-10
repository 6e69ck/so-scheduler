# Development API relay through Expo

Status: implemented (2026-11-10).

Dependencies: [API foundation](v2-api.md), [Native API session gate](v2-native-auth.md), [WSL tunnel](v2-wsl-tunnel.md).

Project-owned metro.config.cjs wraps Expo's existing Metro middleware. Only /api/v2 paths are relayed by dev/api-relay.cjs to 127.0.0.1:4100 (SO_V2_API_PORT overrides the target port). Method, body, Bearer header, and API status/response are preserved. Unmatched paths continue through Metro. Upstream errors return JSON 502; there is no local-data fallback. The upstream host is fixed to loopback and cannot be chosen by the caller. No installed package files or dependencies are patched.

In native development with no EXPO_PUBLIC_API_URL override, API origin is derived from Constants.expoConfig.hostUri. Tunnel origins use HTTPS; LAN origins use the Metro port. The same Expo ngrok tunnel therefore serves the bundle and API requests. Leave the old localhost:4100 override unset on a phone. An explicit API origin takes precedence; production requires that explicit address and never relies on Metro.

Run API and Expo together using pnpm dev:v2, or the individual v2 API/app commands. Restart Metro after changing its config or environment and reload Expo Go. The development tunnel makes these authenticated API endpoints reachable through its public URL; it remains a development setup.

Validation: relay tests check method/body/header/status preservation, unmatched bundle paths, upstream 401, and 502. An actual temporary Metro + API integration check verified anonymous bootstrap 401, login 200, authenticated bootstrap 200. Test servers were stopped afterward. No physical-device test has been claimed.
