# ToggleOps testing guide

Phase 4 backend • Automated and manual verification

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

## Running automated checks

Use the Node.js version specified in `.nvmrc` (`v24.24.0`):

```bash
cd server
npm run lint
npm run format:check
npm test
```

Latest automated run: `8` test files passed, `109` tests passed, `0` failed. Automated tests never connect to the live Atlas database.

## Developer-performed manual MongoDB Atlas verification

Manual checks were performed separately by the developer against a live local server connected to MongoDB Atlas (real database IDs, credentials, cookies, JWTs and connection strings omitted). Automated tests above mock Mongoose operations and are distinct from these live database checks.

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

## Regression history

- **Unknown routes returning HTTP 500 instead of HTTP 404:** An earlier defect in the custom `AppError` implementation caused unmatched routes forwarded by `notFound` to produce HTTP `500` instead of HTTP `404`. After fixing `AppError`, `health.test.js` verifies that `GET /api/v1/unknown` returns HTTP `404` with `error.code: 'ROUTE_NOT_FOUND'`.
- **Express 5 startup bind errors and runtime error exit status:** Addressed in `server/src/server.js` and covered by `server/tests/server.test.js` (including a real occupied-port `EADDRINUSE` check and non-zero exit verification for runtime server errors).
