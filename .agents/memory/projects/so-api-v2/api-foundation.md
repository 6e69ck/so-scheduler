# API foundation

[observed] (2026-11-10) V2 API work is isolated in `so-api-v2`; the V1 scheduling service remains operational during prototype development.

[observed] (2026-11-10) Native protected content is authorized by a server-validated Bearer session; a stored token alone does not grant access. See [native session gate](../so-hub-app-v2/native-session-gate.md) and [development relay](development-api-relay.md).
