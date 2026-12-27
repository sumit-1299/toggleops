# ToggleOps testing guide

Full-stack MVP • Automated and manual verification

## Testing strategy

ToggleOps separates fast, deterministic automated tests from live infrastructure checks:

- **Automated unit and API tests (Vitest + Supertest):** Exercise validation, JWT signing/verification, Express middleware, route contracts, server startup/shutdown lifecycle, and error handling without requiring live MongoDB Atlas access or credentials.
- **Mocked database testing:** Mongoose model and connection calls are mocked in automated tests so test runs remain isolated, repeatable and safe from destructive operations.
- **Manual MongoDB Atlas integration testing:** Live database connectivity, persistence, cookie handling and auth workflows are verified independently against a configured Atlas cluster.
- **Regression testing:** Fixes for discovered defects are locked in with targeted automated checks so regressions fail CI/local test runs immediately.

## Test suites

Located under `server/tests/`:

| File | Tests | Scope |
| --- | --- | --- |
| `env.test.js` | 13 | Port, `NODE_ENV`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` and duration parsing |
| `database.test.js` | 9 | Mocked Mongoose connect/disconnect, sanitized status, bounded ping and error handling |
| `server.test.js` | 5 | Express 5 `app.listen` error handling (including real occupied-port `EADDRINUSE`), DB cleanup on startup failure, runtime error exit status and graceful shutdown |
| `health.test.js` | 12 | `/api/v1/health`, `/api/v1/ready`, unknown route 404, Helmet headers and CORS header |
| `errorHandler.test.js` | 5 | Malformed JSON, oversized payload, `AppError`, sanitized 500 handling and `headersSent` delegation |
| `auth.test.js` | 12 | `User` schema safety, registration validation, real bcrypt cost-12 hash verification, duplicate email, `11000` race condition and sanitized errors |
| `authFlow.test.js` | 11 | HS256 JWT signing/verification, Supertest agent login → profile → logout flow, cookie attributes, `Secure` flag in production, generic 401 errors, expired/wrong-issuer/wrong-audience/wrong-alg JWTs, deleted user and origin checks |
| `project.test.js` | 42 | `Project` schema and compound unique index, auth enforcement, owner isolation, CRUD create/list/get/update, name normalization, case-only rename, partial `$set` updates, concurrent disappearance (`404`), duplicate/11000 handling (`409`), cross-user rename collision (`404`), boundary validation (80/81, 500/501, non-string, `null`, whitespace), origin checks and sanitized errors |
| `setting.test.js` | 40 | `Setting`/`AuditLog` schemas and indexes, strict non-coerced JSON types, `false`/`0`/`""` preservation, `confirmProduction` enforcement (incl. flag creation), immutable field rejection, ownership isolation, targeted `$set` updates, snapshot independence, no-op skipping, hard deletion, session propagation, retry snapshot reset, commit failure and exact error/awaited `endSession` verification |
| `setting.routes.test.js` | 68 | All 6 nested settings endpoints, single-pass `authenticate`, origin checks, discriminated `kind` creation, `confirmProduction` rejections (`false`, `"true"`, `1`), numeric-string & `11000` handling, description update `404`s, search/kind/environment/state filtering with exact MongoDB filter assertions, regex escaping (`\`, `?`, `|`), repeated/nested/unknown query rejection and sanitized failures |
| `history.routes.test.js` | 29 | Audit history endpoint, auth/ownership enforcement, invalid `projectId`, newest-first `{ createdAt: -1, _id: -1 }` sorting, pagination & exact-multiple/past-end boundaries, empty history, deleted setting snapshots, falsy snapshot values, missing/unpopulated actor handling, actor/snapshot sanitization and strict query validation |
| `dashboard.routes.test.js` | 18 | Dashboard overview endpoint, auth/ownership enforcement, owner-scoped `projectCount`, `Setting.aggregate` `ObjectId` matching and environment scoping, boolean configuration exclusion (including config-only projects), 5-item `recentChanges` reuse, empty projects, strict query validation and sanitized errors |
| `config.routes.test.js` | 15 | Consumer configuration endpoint, auth/ownership enforcement, environment-only projection, flag vs. setting separation, JSON type and `false`/`0`/`""` preservation, safe handling of `constructor`/`prototype` keys, invalid/missing-env skipping, empty config, `no-store` cache headers, strict query validation and sanitized errors |

## Frontend test suites

Located under `client/src/`:

| File | Tests | Scope |
| --- | --- | --- |
| `app/ThemeProvider.test.jsx` | 4 | Dark default, theme toggle persistence and unavailable storage handling |
| `app/queryClient.test.js` | 4 | Conservative retry defaults (skips `4xx`, aborts and malformed responses) |
| `components/ui/components.test.jsx` | 11 | Button loading/disabled, Input accessibility, PasswordInput, ToggleSwitch keyboard and EnvironmentBadge |
| `lib/apiClient.test.js` | 8 | Credentials inclusion, JSON parsing, structured errors, network failures, timeout and abort |
| `features/auth/authApi.test.js` | 31 | Auth API contracts, credentials and malformed successful response rejection |
| `features/auth/authSchemas.test.js` | 6 | Registration/login Zod schemas including 12-char min and 72-byte UTF-8 max |
| `features/auth/authFlows.test.jsx` | 15 | Login, registration, duplicate email, route guards, session restore, logout and cache cleanup |
| `features/projects/projectApi.test.js` | 4 | Project CRUD requests, validation and response checks |
| `features/projects/projectWorkspace.test.jsx` | 12 | Empty onboarding, create/select/rename/edit, duplicates, invalid IDs, cache isolation and logout |
| `features/dashboard/dashboardApi.test.js` | 13 | Dashboard request contract, strict response validation and formatting helpers |
| `features/dashboard/dashboardOverview.test.jsx` | 8 | Real counts, zero states, distribution bar, activity summaries, env URL persistence and retry |
| `features/settings/settingApi.test.js` | 15 | Settings read/mutation APIs, strict types and exact payloads |
| `features/settings/settingsWorkspace.test.jsx` | 7 | Flag/config tables, search/filter URL persistence, keyboard env tabs and projectCount invalidation |
| `features/settings/featureFlagMutations.test.jsx` | 9 | Flag creation, dev/staging toggle, production confirm/cancel, failure rollback and cache sync |
| `features/settings/configurationMutations.test.jsx` | 7 | Typed config create/edit across `boolean`/`number`/`string`, falsy values, no-op and prod confirm |
| `features/settings/settingManagement.test.jsx` | 5 | Description edit/clear, 500-char limit, exact-key + checkbox delete and detail cache removal |
| `features/history/historyApi.test.js` | 13 | Paginated request/validation, URL param overflow guard, diff helpers and stale `401` protection |
| `features/history/historyPage.test.jsx` | 7 | Event rendering, expandable diffs, falsy values, pagination, out-of-range recovery and invalidation |
| `features/playground/playgroundApi.test.js` | 29 | Strict config parsing, `constructor`/`prototype` keys, pure fallback logic, `4xx` precedence and stale `401` |
| `features/playground/playgroundPage.test.jsx` | 7 | Live preview, 10s polling, pause/resume, StrictMode cleanup, `CACHED`/`DEFAULTS`/recovery and outage sim |

## Running automated checks

Use the Node.js version specified in `.nvmrc` (`v24.24.0`):

```bash
# Backend
cd server
npm run lint
npm run format:check
npm test

# Frontend
cd ../client
npm run lint
npm run format:check
npm test
npm run build
```

Latest verified automated runs on Node.js `v24.24.0`:

- **Backend (`server/`):** `13` test files passed, `279` tests passed, `0` failed (mocked Mongoose models; never connects to live Atlas).
- **Frontend (`client/`):** `20` test files passed, `215` tests passed, `0` failed (mocked `fetch`; never connects to a running backend).
- **Combined total:** `33` test files passed, `494` tests passed, `0` failed.
- **Production frontend build (`client/`):** Passed (`dist/index.html` `1.36 kB`, CSS `56.66 kB`, JS `748.19 kB` minified; existing Vite `>500 kB` chunk-size advisory unchanged).

## Verification layers distinguished

- **Automated mocked tests:** Backend (`279`) and frontend (`215`) suites run deterministically without live MongoDB Atlas or network access.
- **Previously recorded live MongoDB Atlas checks:** Executed manually by the developer against Atlas using the backend API and standalone scripts documented below (not re-run during documentation finalization).
- **Developer-performed browser verification:** Full end-to-end visual inspection and interactive two-tab live browser walkthroughs against a running backend and MongoDB Atlas instance should be performed separately by the developer; automated tests do not substitute for manual browser verification.

## Developer-performed manual MongoDB Atlas verification

Manual checks and standalone verification scripts were performed separately by the developer against live MongoDB Atlas databases (real database IDs, credentials, cookies, JWTs and connection strings omitted). Automated tests above mock Mongoose operations and are distinct from these live database checks.

### Readiness and authentication

| Check | Expected / Observed Result |
| --- | --- |
| `GET /api/v1/ready` (MongoDB Atlas) | HTTP `200` — `status: ready`, `service: toggleops-api`, `database: connected` |
| `POST /api/v1/auth/register` (persistence) | HTTP `201` — user persisted in MongoDB Atlas |
| `POST /api/v1/auth/login` (valid credentials) | HTTP `200` |
| `GET /api/v1/auth/me` (authenticated request) | HTTP `200` |
| `GET /api/v1/auth/me` (unauthenticated request) | HTTP `401` |
| `POST /api/v1/auth/login` (incorrect password) | HTTP `401` |
| `POST /api/v1/auth/logout` (authenticated request) | HTTP `200` |
| `GET /api/v1/auth/me` (request after cookie logout) | HTTP `401` |

### Project management

| Check | Expected / Observed Result |
| --- | --- |
| Authenticated project creation | Succeeded (HTTP `201`) |
| Same-owner duplicate project name | Rejected with HTTP `409` |
| Identical project names across different owners | Permitted |
| Owner-scoped project listing | Returned only the authenticated owner's projects |
| Unauthenticated project access | Returned HTTP `401` |
| Cross-user reads and updates | Returned HTTP `404` |
| Description-only `PATCH` | Preserved existing project name |
| Rename `PATCH` | Preserved existing description |
| Client-supplied `ownerId` and `createdAt` | Rejected (HTTP `400`) |
| Invalid ObjectId path parameter | Rejected (HTTP `400`) |
| Empty `PATCH` request body | Rejected (HTTP `400`) |
| Updated project persistence and timestamps | Persisted update; `createdAt` preserved and `updatedAt` advanced |
| Two concurrent identical creation requests | Returned HTTP `201` and HTTP `409`, with one resulting project persisted |
| Second user's independent project isolation | Remained unchanged |
| MongoDB Atlas index `ownerId_1_normalizedName_1` | Confirmed `UNIQUE`, `COMPOUND` and `READY` |

*(Note: The concurrent live creation check confirmed one `201`, one `409` and a single stored document, without proving whether the `409` originated from the pre-check query or the MongoDB `11000` duplicate-key handler.)*

### Settings, feature flags, search and filtering

| Check | Expected / Observed Result |
| --- | --- |
| Live integration script (`verify-settings-live.js`) | Two independent executions; `8` checks passed per execution; `0` cleanup failures |
| Concurrent duplicate feature flag creation | Returned HTTP `201` and HTTP `409` (`SETTING_KEY_ALREADY_EXISTS`), one setting persisted |
| Concurrent `development` and `staging` updates | Both returned HTTP `200`; sibling values preserved (`production` stayed `false`) |
| No-op `staging` update | Returned HTTP `200`; value and `updatedAt` preserved |
| Production confirmation enforcement | Missing, `"true"` and `false` rejected with HTTP `400`; literal `true` succeeded |
| Cross-user ownership isolation | Returned HTTP `404` for read, update, delete and list; second user created identical key independently |
| Hard deletion and retained audit history | Unconfirmed delete returned HTTP `400`; confirmed delete returned HTTP `200` and subsequent read returned HTTP `404`; audit history retained |
| Search and filtering (manual requests) | Verified through `12` manual requests across search, kind, environment and state filters |
| MongoDB Atlas database indexes | Confirmed `settings` unique compound index `(projectId, key)` and `auditlogs` index `(projectId, createdAt descending)` |

### Audit history, dashboard and consumer configuration

| Check | Expected / Observed Result |
| --- | --- |
| Live integration script (`verify-read-apis-live.js`) | `11` checks passed, `0` failed; exit code `0`; `0` cleanup failures |
| Authentication and ownership isolation | Unauthenticated requests returned HTTP `401`; cross-user access returned HTTP `404` across history, dashboard and config |
| Invalid query rejection | Missing/invalid/repeated/unexpected query parameters returned HTTP `400` |
| Empty project responses | Returned zero counts, empty `recentChanges`, empty history (`totalPages: 0`) and empty `{ flags: {}, settings: {} }` |
| Dashboard counts and boolean config exclusion | Matched actual settings across environments; boolean configurations excluded from flag counts |
| Consumer environment isolation and type preservation | Returned only requested environment values with JSON types and `false`, `0`, `""` preserved |
| Cache-control headers | Verified `Cache-Control` `no-store` headers on consumer configuration responses |
| Audit ordering, pagination and snapshot accuracy | Confirmed newest-first ordering, deterministic pagination, sanitized actor fields and `before`/`after` snapshots |
| Deleted setting history retention | Deleted setting removed from config/dashboard while retaining its `deleted` audit snapshot (`after: null`) |

### Isolated transaction rollback verification

| Check | Expected / Observed Result |
| --- | --- |
| Rollback script (`verify-transaction-rollback.js`) | `10` checks passed; `0` cleanup failures against dedicated `toggleops_rollback_test` database |
| Controlled failure simulation | Real MongoDB transaction with simulated application-level `AuditLog.create` failure |
| In-transaction mutation visibility | Confirmed `staging: true` visible inside active transaction before simulated failure |
| Rollback outcome | Original values (`staging: false`, siblings unchanged), `updatedAt` and audit event count preserved after abort |
| Recovery transaction | Subsequent normal `staging: true` update succeeded and recorded the expected audit event |

*(Note: The rollback script simulates an application-level audit insertion failure inside the transaction; it does not simulate a MongoDB server crash, network partition or genuine transient driver retry.)*

## Running live verification scripts

All scripts are manually invoked (never executed by `npm test`) using Node.js `v24.24.0`. Never commit credentials or connection strings.

1. **Settings live API verification** (requires the backend running on `http://localhost:5000`; does not read `.env` or connect to MongoDB directly):

```bash
cd server
node scripts/verify-settings-live.js
```

   - Creates two temporary test users, two temporary projects and two temporary flags. Deletes only the temporary settings created during the run; the generated test users, projects and audit log entries remain in the development database for inspection.

2. **Read APIs live verification** (requires the backend running on `http://localhost:5000` with a connected database; Node.js built-ins only; does not read `.env` or connect to MongoDB directly):

```bash
cd server
node scripts/verify-read-apis-live.js
```

   - Verifies readiness (`/api/v1/ready`), unauthenticated `401`, cross-user `404`, strict query validation `400`, empty project responses, dashboard counts (including boolean configuration exclusion and environment scoping), consumer configuration isolation (`false`, `0`, `""`, no internal metadata, `no-store` headers), audit history ordering/pagination/actor sanitization (excluding no-op updates) and hard-deletion audit retention.
   - Creates two temporary test users, two temporary projects and five temporary settings in Project A using in-memory cookies only (never printing credentials or cookies). Deletes only the temporary settings created during the run; the generated test users, projects and Project A audit log entries remain in the development database for inspection.

3. **Transaction rollback verification** (requires a replica-set URI explicitly targeting `toggleops_rollback_test`; never falls back to `MONGODB_URI` and refuses `toggleops`):

```bash
cd server
MONGODB_TEST_URI="<replica-set-uri-for-toggleops_rollback_test>" node scripts/verify-transaction-rollback.js
```

   - Deletes only the records created by that run (never calls `dropDatabase`) and disconnects Mongoose on exit.

## Regression history

- **Unknown routes returning HTTP 500 instead of HTTP 404:** An earlier defect in the custom `AppError` implementation caused unmatched routes forwarded by `notFound` to produce HTTP `500` instead of HTTP `404`. After fixing `AppError`, `health.test.js` verifies that `GET /api/v1/unknown` returns HTTP `404` with `error.code: 'ROUTE_NOT_FOUND'`.
- **Express 5 startup bind errors and runtime error exit status:** Addressed in `server/src/server.js` and covered by `server/tests/server.test.js` (including a real occupied-port `EADDRINUSE` check and non-zero exit verification for runtime server errors).
