# Database connection failures

[stated] (2026-11-10) When MongoDB is unavailable, API actions should report `Can't reach server` instead of operating on temporary in-memory data.

[observed] (2026-11-10) The production API instance enables a database availability guard for `/api/v2/*`, returning HTTP 503 with the same message until MongoDB reconnects; `/health` reports 503 while disconnected.

[observed] (2026-11-10) Unit-created apps retain the in-memory store by default. The V2 API process opts into the MongoDB requirement explicitly.

[observed] (2026-11-10) This behavior is paired with the native [connection recovery UX](../so-hub-app-v2/connection-recovery.md).
