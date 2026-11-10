# Connection recovery

[stated] (2026-11-10) A missing server/database connection should show `Can't reach server` for actions and should not sign the user out.

[observed] (2026-11-10) Network and API 5xx errors use the same user-facing message. The app retains a token received during login if the follow-up identity or bootstrap request cannot reach the server, and retries session restoration without deleting the token.

[observed] (2026-11-10) A cold start with a previously saved token but no server connection shows a retry/sign-out screen; it does not expose cached protected data before the server confirms the account.

[observed] (2026-11-10) This feature depends on the API's [database connection failure behavior](../so-api-v2/connection-failures.md) and [account lifecycle and authentication rules](../so-api-v2/account-lifecycle-management.md).
