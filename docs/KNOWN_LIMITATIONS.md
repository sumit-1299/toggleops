# ToggleOps known limitations

Full-stack MVP • Current constraints and deferred scope

## Authentication and session management

- **Stateless logout cannot revoke copied JWTs:** `POST /api/v1/auth/logout` clears the `toggleops_auth` cookie in the browser, but a JWT copied before logout remains cryptographically valid until its expiration time (`exp`). Server-side token revocation/denylists and refresh tokens are not implemented.
- **No rate limiting on auth endpoints:** `POST /api/v1/auth/register` and `POST /api/v1/auth/login` do not yet enforce request rate limiting or account lockout against automated abuse.
- **Minor timing difference on login lookup:** `loginUser` returns immediately when an email is not found instead of running a dummy `bcrypt.compare`. Both unknown emails and incorrect passwords return the same generic HTTP `401` (`INVALID_CREDENTIALS`) payload, though response latency differs.
- **Same-site cookie configuration:** Cookies use `SameSite=Lax`, which fits the current same-site setup (`http://localhost:5173` and `http://localhost:5000`). Cross-site production deployments will require HTTPS with `SameSite=None; Secure` and matching CORS configuration.
- **No role-based access control or password reset:** Accounts currently have no roles, email verification, MFA or password-reset flow.

## Testing and integration coverage

- **Mocked dependencies in automated tests:** All 279 backend tests mock Mongoose operations (`User`, `Project`, `Setting`, `AuditLog` models, transaction sessions and connection methods), and all 215 frontend tests mock `fetch` responses. Live MongoDB Atlas checks and standalone verification scripts are run manually rather than in automated CI.
- **Simulated vs. infrastructure transaction failures:** `server/scripts/verify-transaction-rollback.js` simulates an application-level `AuditLog.create` failure inside a real transaction. It does not simulate a MongoDB server crash, network partition or genuine transient driver retry.
- **Unisolated concurrency rejection source:** Live concurrent duplicate creation checks confirmed one `201`, one `409` and one persisted document, without isolating whether the `409` came from the pre-check query or the MongoDB `11000` duplicate-key handler.
- **End-to-end browser verification separate from unit tests:** React frontend modules (authentication, projects, dashboard, settings, audit history and consumer playground) are implemented and covered by 215 mocked Vitest/RTL tests, but automated full-stack browser tests (e.g. Playwright against a live replica set) are not yet included; two-tab live browser verification is performed manually.
- **Entrypoint bootstrap not unit-tested:** `server/tests/server.test.js` exercises `createServerLifecycle`, while the `isEntrypoint` dynamic-import block in `server/src/server.js` runs only when `node src/server.js` starts directly.

## Frontend and consumer resilience constraints

- **In-memory consumer cache only:** Validated snapshots in the Consumer Playground are stored in memory inside TanStack Query and disappear on full browser reload (as intended by R09).
- **No maximum cache age warning:** Cached fallback snapshots can remain stale throughout an outage; maximum cache age warnings are deferred as a future enhancement.
- **Vite bundle-size advisory:** The single production JS entry bundle (`~748 kB` minified) exceeds Vite's default `500 kB` warning threshold. Route-level code splitting is deferred.

## Deferred MVP scope

- **Unimplemented planned capabilities:** Project deletion, team roles/RBAC, percentage rollouts, WebSocket/SSE push updates, maximum cache age warnings and automated end-to-end browser testing are deferred beyond the MVP.

## Operational notes

- **No startup retry/backoff:** If MongoDB Atlas is unreachable at boot, the server fails fast and exits with status `1` rather than retrying with backoff.
- **Node.js `bcrypt` install-script notice:** npm 11 reports an `allowScripts` notice for `bcrypt@6.0.0` (`node-gyp-build` / `node-gyp rebuild`); the module loads and runs cleanly on Node.js `v24.24.0`.
- **Single-process Node.js shell alignment:** Ensure Node.js `v24.24.0` (matching `.nvmrc`) is active in development and CI shells.
