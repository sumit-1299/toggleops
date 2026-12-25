# ToggleOps known limitations

Phase 4 backend • Current MVP constraints

## Authentication and session management

- **Stateless logout cannot revoke copied JWTs:** `POST /api/v1/auth/logout` clears the `toggleops_auth` cookie in the browser, but a JWT copied before logout remains cryptographically valid until its expiration time (`exp`). Server-side token revocation/denylists and refresh tokens are not implemented.
- **No rate limiting on auth endpoints:** `POST /api/v1/auth/register` and `POST /api/v1/auth/login` do not yet enforce request rate limiting or account lockout against automated abuse.
- **Minor timing difference on login lookup:** `loginUser` returns immediately when an email is not found instead of running a dummy `bcrypt.compare`. Both unknown emails and incorrect passwords return the same generic HTTP `401` (`INVALID_CREDENTIALS`) payload, though response latency differs.
- **Same-site cookie configuration:** Cookies use `SameSite=Lax`, which fits the current same-site setup (`http://localhost:5173` and `http://localhost:5000`). Cross-site production deployments will require HTTPS with `SameSite=None; Secure` and matching CORS configuration.
- **No role-based access control or password reset:** Accounts currently have no roles, email verification, MFA or password-reset flow.

## Testing and integration coverage

- **Mocked database in automated tests:** All 109 automated tests mock Mongoose operations (`User` and `Project` models and connection methods). Live MongoDB Atlas connectivity, unique index enforcement, auth and project flows are verified manually rather than in automated CI runs.
- **Unisolated concurrency rejection source:** Live verification of two concurrent identical project creations confirmed one `201`, one `409` and one persisted document, but did not distinguish whether the `409` came from the pre-check query or the MongoDB `11000` duplicate-key handler.
- **Browser-based auth integration pending:** End-to-end authentication flows have not yet been integrated or tested from the React frontend (`client/`).
- **Entrypoint bootstrap not unit-tested:** `server/tests/server.test.js` exercises `createServerLifecycle`, while the `isEntrypoint` dynamic-import block in `server/src/server.js` runs only when `node src/server.js` starts directly.

## Deferred MVP scope

- **Unimplemented planned capabilities:** Project deletion, project list pagination, feature flags/settings and audit logs are intentionally deferred to upcoming development phases rather than missing behaviour in the current module.

## Operational notes

- **No startup retry/backoff:** If MongoDB Atlas is unreachable at boot, the server fails fast and exits with status `1` rather than retrying with backoff.
- **Node.js `bcrypt` install-script notice:** npm 11 reports an `allowScripts` notice for `bcrypt@6.0.0` (`node-gyp-build` / `node-gyp rebuild`); the module loads and runs cleanly on Node.js `v24.24.0`.
- **Single-process Node.js shell alignment:** Ensure Node.js `v24.24.0` (matching `.nvmrc`) is active in development and CI shells.
