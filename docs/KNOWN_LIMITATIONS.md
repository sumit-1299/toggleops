# ToggleOps known limitations

Phase 4 backend • Current MVP constraints

## Authentication and session management

- **Stateless logout cannot revoke copied JWTs:** `POST /api/v1/auth/logout` clears the `toggleops_auth` cookie in the browser, but a JWT copied before logout remains cryptographically valid until its expiration time (`exp`). Server-side token revocation/denylists and refresh tokens are not implemented.
- **No rate limiting on auth endpoints:** `POST /api/v1/auth/register` and `POST /api/v1/auth/login` do not yet enforce request rate limiting or account lockout against automated abuse.
- **Minor timing difference on login lookup:** `loginUser` returns immediately when an email is not found instead of running a dummy `bcrypt.compare`. Both unknown emails and incorrect passwords return the same generic HTTP `401` (`INVALID_CREDENTIALS`) payload, though response latency differs.
- **Same-site cookie configuration:** Cookies use `SameSite=Lax`, which fits the current same-site setup (`http://localhost:5173` and `http://localhost:5000`). Cross-site production deployments will require HTTPS with `SameSite=None; Secure` and matching CORS configuration.
- **No role-based access control or password reset:** Accounts currently have no roles, email verification, MFA or password-reset flow.

## Testing and integration coverage

- **Mocked database in automated tests:** All 279 automated tests mock Mongoose operations (`User`, `Project`, `Setting`, `AuditLog` models, transaction sessions and connection methods). Live MongoDB Atlas checks and standalone verification scripts are run manually rather than in automated CI.
- **Read API live script not yet executed:** `server/scripts/verify-read-apis-live.js` has passed syntax checks only and has not yet been executed against a live backend and MongoDB instance.
- **Simulated vs. infrastructure transaction failures:** `server/scripts/verify-transaction-rollback.js` simulates an application-level `AuditLog.create` failure inside a real transaction. It does not simulate a MongoDB server crash, network partition or genuine transient driver retry.
- **Unisolated concurrency rejection source:** Live concurrent duplicate creation checks confirmed one `201`, one `409` and one persisted document, without isolating whether the `409` came from the pre-check query or the MongoDB `11000` duplicate-key handler.
- **Browser-based integration pending:** End-to-end authentication, project management, settings, history, dashboard and consumer playground workflows (including polling, in-memory caching, outage fallback and browser checks) have not yet been integrated or tested from the React frontend (`client/`).
- **Entrypoint bootstrap not unit-tested:** `server/tests/server.test.js` exercises `createServerLifecycle`, while the `isEntrypoint` dynamic-import block in `server/src/server.js` runs only when `node src/server.js` starts directly.

## Deferred MVP scope

- **Unimplemented planned capabilities:** Project deletion and React frontend integration (console UI, playground polling, timeout handling, in-memory caching, outage defaults/fallback and browser-based verification) are deferred to upcoming development phases.

## Operational notes

- **No startup retry/backoff:** If MongoDB Atlas is unreachable at boot, the server fails fast and exits with status `1` rather than retrying with backoff.
- **Node.js `bcrypt` install-script notice:** npm 11 reports an `allowScripts` notice for `bcrypt@6.0.0` (`node-gyp-build` / `node-gyp rebuild`); the module loads and runs cleanly on Node.js `v24.24.0`.
- **Single-process Node.js shell alignment:** Ensure Node.js `v24.24.0` (matching `.nvmrc`) is active in development and CI shells.
