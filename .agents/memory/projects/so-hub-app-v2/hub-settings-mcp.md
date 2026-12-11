# Admin Hub Settings (MCP Connectors)

- [stated] (2026-12-11) Expose an admin-only Hub Settings screen to manage MCP connectors, OAuth/bearer tokens, and connection setup.
- [observed] (2026-12-11) Implemented [`so-hub-app-v2/src/app/settings.tsx`](../../../../so-hub-app-v2/src/app/settings.tsx) (registered in [`_layout.tsx`](../../../../so-hub-app-v2/src/app/_layout.tsx)) with admin-only entry points on [`profile.tsx`](../../../../so-hub-app-v2/src/app/profile.tsx) and [`management.tsx`](../../../../so-hub-app-v2/src/app/(tabs)/management.tsx).
- [observed] (2026-12-11) Displays the remote OAuth 2.1 `/mcp` endpoint URL with `Share`, setup instructions for ChatGPT / Meta Muse / `pnpm mcp:setup`, scoped token generation (one-time reveal), active/revoked/expired token management with confirmed revocation, and recent MCP audit logs.
- Related: [MCP connector & OAuth 2.1](../so-api-v2/mcp-connector.md).
