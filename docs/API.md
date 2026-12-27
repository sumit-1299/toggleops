# ToggleOps API reference

Full-stack MVP • Implemented backend endpoints consumed by the React client

All endpoints are served under `/api/v1`. Request and response bodies use JSON (maximum request body size: `100kb`).

## Common behaviour

- **Security headers:** Applied globally via `helmet()`.
- **CORS:** Allows requests from the validated `CLIENT_URL` origin with `credentials: true`.
- **Origin verification:** On state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`), browser requests with a disallowed `Origin`, a cross-origin `Referer`, or `Sec-Fetch-Site: cross-site` are rejected with HTTP `403` (`FORBIDDEN_ORIGIN`). Non-browser API clients that omit origin metadata headers are allowed.
- **Error envelope:** All errors returned by centralized error handling follow:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Actionable error message"
  }
}
```

- **Unknown routes:** Unmatched paths return HTTP `404` with code `ROUTE_NOT_FOUND`.
- **Common request errors:** Malformed JSON returns HTTP `400` (`INVALID_JSON`); payloads over `100kb` return HTTP `413` (`PAYLOAD_TOO_LARGE`); unexpected failures return a sanitized HTTP `500` (`INTERNAL_SERVER_ERROR`).

## Endpoint summary

| Method | Path | Authentication | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Liveness check |
| `GET` | `/api/v1/ready` | Public | Readiness check including MongoDB ping |
| `POST` | `/api/v1/auth/register` | Public | Register a new user account |
| `POST` | `/api/v1/auth/login` | Public | Authenticate and set HttpOnly JWT cookie |
| `GET` | `/api/v1/auth/me` | Required (`toggleops_auth` cookie) | Retrieve the authenticated user's profile |
| `POST` | `/api/v1/auth/logout` | Public (clears cookie) | Clear the authentication cookie |
| `POST` | `/api/v1/projects` | Required (`toggleops_auth` cookie) | Create a project owned by the authenticated user |
| `GET` | `/api/v1/projects` | Required (`toggleops_auth` cookie) | List projects owned by the authenticated user |
| `GET` | `/api/v1/projects/:id` | Required (`toggleops_auth` cookie) | Retrieve an owned project by ID |
| `PATCH` | `/api/v1/projects/:id` | Required (`toggleops_auth` cookie) | Partially update an owned project's name or description |
| `POST` | `/api/v1/projects/:projectId/settings` | Required (`toggleops_auth` cookie) | Create a feature flag or typed configuration setting |
| `GET` | `/api/v1/projects/:projectId/settings` | Required (`toggleops_auth` cookie) | List, search and filter settings for an owned project |
| `GET` | `/api/v1/projects/:projectId/settings/:key` | Required (`toggleops_auth` cookie) | Retrieve a setting with all three environment values |
| `PATCH` | `/api/v1/projects/:projectId/settings/:key/value` | Required (`toggleops_auth` cookie) | Update one environment's value |
| `PATCH` | `/api/v1/projects/:projectId/settings/:key/description` | Required (`toggleops_auth` cookie) | Update or clear a setting's description |
| `DELETE` | `/api/v1/projects/:projectId/settings/:key` | Required (`toggleops_auth` cookie) | Hard-delete a setting across all environments |
| `GET` | `/api/v1/projects/:projectId/history` | Required (`toggleops_auth` cookie) | List paginated audit history events for an owned project |
| `GET` | `/api/v1/projects/:projectId/dashboard` | Required (`toggleops_auth` cookie) | Retrieve owner project count, flag/config counts and recent changes |
| `GET` | `/api/v1/projects/:projectId/config` | Required (`toggleops_auth` cookie) | Retrieve environment-specific read-only flags and configuration values |

---

## `GET /api/v1/health`

- **Purpose:** Reports API liveness independent of database availability while the server is running.
- **Authentication:** None.

### Example success response (`200 OK`)

```json
{
  "status": "ok",
  "service": "toggleops-api",
  "timestamp": "2026-12-25T12:00:00.000Z",
  "uptime": 12.345
}
```

### Possible error responses

- `500 INTERNAL_SERVER_ERROR` on unexpected server failures.

---

## `GET /api/v1/ready`

- **Purpose:** Reports API readiness by checking Mongoose connection state and running a bounded MongoDB `ping` (2-second timeout). Never exposes connection strings, hostnames, credentials or stack traces.
- **Authentication:** None.

### Example success response (`200 OK`)

```json
{
  "status": "ready",
  "service": "toggleops-api",
  "database": "connected",
  "timestamp": "2026-12-25T12:00:00.000Z"
}
```

### Possible error responses

- `503 Service Unavailable` when MongoDB is disconnected, connecting, disconnecting or fails to respond to ping:

```json
{
  "status": "not_ready",
  "service": "toggleops-api",
  "database": "unavailable",
  "timestamp": "2026-12-25T12:00:00.000Z"
}
```

---

## `POST /api/v1/auth/register`

- **Purpose:** Creates a new user account with a bcrypt-hashed password (cost factor `12`).
- **Authentication:** None.

### Request body

```json
{
  "name": "Ada Lovelace",
  "email": "ada.lovelace@example.com",
  "password": "ExampleStrongPassword!123"
}
```

### Validation rules

Strict Zod validation (`z.strictObject`): unexpected fields (including `passwordHash`, `ownerId`, `createdAt`, `updatedAt` and `role`) are rejected.

- `name`: required string, trimmed (display casing preserved), 2–80 characters.
- `email`: required valid email address, trimmed and lowercased before uniqueness check and persistence.
- `password`: required string, minimum 12 characters, maximum 72 UTF-8 bytes; never trimmed or altered.

### Example success response (`201 Created`)

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Ada Lovelace",
      "email": "ada.lovelace@example.com",
      "createdAt": "2026-12-25T12:00:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: missing/invalid fields, short or >72-byte password, or unexpected fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `409 EMAIL_ALREADY_EXISTS`: account with the normalized email already exists (including concurrent duplicate-key race conditions).
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or server failure.

---

## `POST /api/v1/auth/login`

- **Purpose:** Verifies credentials against the stored bcrypt hash, signs an `HS256` JWT (with `sub`, `iss`, `aud` and `exp` claims only), and sets the `toggleops_auth` authentication cookie. JWTs are never returned in the JSON body.
- **Authentication:** None.

### Cookie attributes

- Name: `toggleops_auth`
- `HttpOnly`: `true`
- `SameSite`: `Lax`
- `Secure`: `true` when `NODE_ENV=production`
- `Path`: `/`
- `Max-Age`: aligned with `JWT_EXPIRES_IN` (default `1h` / `3600` seconds)

### Request body

```json
{
  "email": "ada.lovelace@example.com",
  "password": "ExampleStrongPassword!123"
}
```

### Validation rules

Strict Zod validation (`z.strictObject`): unexpected fields are rejected.

- `email`: required valid email address, trimmed and lowercased.
- `password`: required non-empty string, maximum 72 UTF-8 bytes; never trimmed or altered.

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Ada Lovelace",
      "email": "ada.lovelace@example.com",
      "createdAt": "2026-12-25T12:00:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: missing/invalid fields, >72-byte password, or unexpected fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `401 INVALID_CREDENTIALS`: unknown email or incorrect password (generic response to avoid account enumeration).
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected server or configuration failure.

---

## `GET /api/v1/auth/me`

- **Purpose:** Returns the authenticated user's public profile after verifying the JWT cookie and confirming the user still exists in MongoDB.
- **Authentication:** Required (`toggleops_auth` HttpOnly cookie with a valid, unexpired `HS256` JWT matching issuer and audience).

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Ada Lovelace",
      "email": "ada.lovelace@example.com",
      "createdAt": "2026-12-25T12:00:00.000Z"
    }
  }
}
```

### Possible error responses

- `401 UNAUTHORIZED`: missing cookie, malformed JWT, invalid signature or algorithm, expired token, mismatched issuer/audience, or user no longer exists.
- `500 INTERNAL_SERVER_ERROR`: unexpected server or configuration failure.

---

## `POST /api/v1/auth/logout`

- **Purpose:** Clears the `toggleops_auth` cookie using matching cookie options (`HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production). Cookie-based logout does not revoke a previously copied JWT before its expiration time (`exp`).
- **Authentication:** None required (idempotent cookie clearing). Origin verification still applies to browser requests.

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "message": "Logged out successfully"
  }
}
```

### Possible error responses

- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `500 INTERNAL_SERVER_ERROR`: unexpected server failure.

---

## Project management endpoints

All project endpoints require authentication via the `toggleops_auth` cookie (`401 UNAUTHORIZED` otherwise). `ownerId` is derived exclusively from the authenticated user and enforced on every database query; nonexistent projects and projects owned by another user both return `404 PROJECT_NOT_FOUND`.

Project names preserve their trimmed display casing in `name`. The server derives `normalizedName` using `trim().toLowerCase()` on creation and rename and enforces uniqueness per owner via a compound unique index on `(ownerId, normalizedName)`. Identical project names are permitted across different owners. Internal fields (`normalizedName`, `__v`) are omitted from API responses.

### Project object

```json
{
  "id": "607f1f77bcf86cd7994390aa",
  "name": "SkillSwap API",
  "description": "Feature flags for SkillSwap",
  "ownerId": "507f1f77bcf86cd799439011",
  "createdAt": "2026-12-25T12:00:00.000Z",
  "updatedAt": "2026-12-25T12:05:00.000Z"
}
```

---

## `POST /api/v1/projects`

- **Purpose:** Creates a new project owned by the authenticated user.
- **Authentication:** Required (`toggleops_auth` cookie).

### Request body

```json
{
  "name": "SkillSwap API",
  "description": "Feature flags for SkillSwap"
}
```

### Validation rules

Strict Zod validation (`z.strictObject`): unexpected fields and client-supplied `ownerId`, `normalizedName`, `createdAt` or `updatedAt` are rejected.

- `name`: required string, trimmed (display casing preserved), 1–80 characters; empty and whitespace-only names are rejected.
- `description`: optional string, trimmed, maximum 500 characters (defaults to `""`).

### Example success response (`201 Created`)

```json
{
  "success": true,
  "data": {
    "project": {
      "id": "607f1f77bcf86cd7994390aa",
      "name": "SkillSwap API",
      "description": "Feature flags for SkillSwap",
      "ownerId": "507f1f77bcf86cd799439011",
      "createdAt": "2026-12-25T12:00:00.000Z",
      "updatedAt": "2026-12-25T12:00:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: missing/empty/whitespace-only/invalid/oversized fields or unexpected/protected fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `409 PROJECT_NAME_ALREADY_EXISTS`: authenticated owner already has a project with the same normalized name (including concurrent duplicate-key errors).
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or server failure.

---

## `GET /api/v1/projects`

- **Purpose:** Lists all projects owned by the authenticated user, sorted newest first (`createdAt` descending).
- **Authentication:** Required (`toggleops_auth` cookie).

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "projects": [
      {
        "id": "607f1f77bcf86cd7994390aa",
        "name": "SkillSwap API",
        "description": "Feature flags for SkillSwap",
        "ownerId": "507f1f77bcf86cd799439011",
        "createdAt": "2026-12-25T12:00:00.000Z",
        "updatedAt": "2026-12-25T12:05:00.000Z"
      }
    ]
  }
}
```

### Possible error responses

- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or server failure.

---

## `GET /api/v1/projects/:id`

- **Purpose:** Retrieves a single project owned by the authenticated user.
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameter:** `:id` must be a valid 24-character hexadecimal MongoDB ObjectId.

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "project": {
      "id": "607f1f77bcf86cd7994390aa",
      "name": "SkillSwap API",
      "description": "Feature flags for SkillSwap",
      "ownerId": "507f1f77bcf86cd799439011",
      "createdAt": "2026-12-25T12:00:00.000Z",
      "updatedAt": "2026-12-25T12:05:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: malformed project ID (validated before querying MongoDB).
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or server failure.

---

## `PATCH /api/v1/projects/:id`

- **Purpose:** Partially updates an owned project's `name` and/or `description`. Unspecified fields are preserved via a targeted `$set` update.
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameter:** `:id` must be a valid 24-character hexadecimal MongoDB ObjectId.

### Request body

```json
{
  "name": "SkillSwap Core",
  "description": "Updated project description"
}
```

### Validation and update rules

- Strict Zod validation (`z.strictObject`): only `name` and `description` are accepted; client-supplied `ownerId`, `normalizedName`, `createdAt`, `updatedAt` and unexpected fields are rejected.
- At least one of `name` or `description` must be provided (empty `{}` bodies are rejected).
- `name` (optional): trimmed string, 1–80 characters. Updating `name` recomputes `normalizedName` server-side; case-only renames of the same project are allowed.
- `description` (optional): trimmed string, maximum 500 characters; an empty string (`""`) clears the description. Description-only updates skip the duplicate-name lookup.
- Ownership (`_id` and `ownerId`) is verified before duplicate-name checks so inaccessible or nonexistent projects always return `404 PROJECT_NOT_FOUND`.
- Server timestamps preserve `createdAt` and advance `updatedAt`.

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "project": {
      "id": "607f1f77bcf86cd7994390aa",
      "name": "SkillSwap Core",
      "description": "Updated project description",
      "ownerId": "507f1f77bcf86cd799439011",
      "createdAt": "2026-12-25T12:00:00.000Z",
      "updatedAt": "2026-12-25T12:10:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: malformed project ID, empty update body, invalid/oversized/whitespace-only fields, or unexpected/protected fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `404 PROJECT_NOT_FOUND`: project does not exist, belongs to another user, or disappears before update completes.
- `409 PROJECT_NAME_ALREADY_EXISTS`: renamed project collides with another project owned by the same user (including concurrent duplicate-key errors).
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or server failure.

---

## Settings and feature flag endpoints

All settings endpoints require authentication via the `toggleops_auth` cookie (`401 UNAUTHORIZED` otherwise) and inherit authentication and `:projectId` from the project router in a single authentication pass. `actorId` is derived exclusively from the authenticated user, and every operation verifies project ownership before accessing settings (`404 PROJECT_NOT_FOUND` for nonexistent or inaccessible projects).

Production safeguards enforce a literal boolean `confirmProduction: true` on:

- Creating any setting (`feature_flag` or `configuration`), because creation introduces a `production` key
- Updating `environment: "production"` via `PATCH .../value`
- Deleting a setting via `DELETE` (removes the key across all three environments)

`development`/`staging` value updates and description-only updates do not require `confirmProduction`. `confirmProduction` is never persisted in `settings` or `auditlogs`, and never bypasses ownership checks.

All setting mutations and their corresponding `auditlogs` entries execute inside the same MongoDB transaction.

### Setting object

```json
{
  "id": "707f1f77bcf86cd7994390cc",
  "projectId": "607f1f77bcf86cd7994390aa",
  "key": "dark_mode",
  "kind": "feature_flag",
  "type": "boolean",
  "description": "Enable dark theme",
  "values": {
    "development": false,
    "staging": true,
    "production": false
  },
  "createdAt": "2026-12-25T12:00:00.000Z",
  "updatedAt": "2026-12-25T12:05:00.000Z"
}
```

---

## `POST /api/v1/projects/:projectId/settings`

- **Purpose:** Creates either a `feature_flag` (always initialized to `false` across all environments) or a typed `configuration` setting (`string`, finite `number` or `boolean` with explicit initial values for all environments).
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameter:** `:projectId` must be a valid 24-character hexadecimal MongoDB ObjectId.

### Request body — feature flag

```json
{
  "key": "dark_mode",
  "kind": "feature_flag",
  "description": "Enable dark theme",
  "confirmProduction": true
}
```

### Request body — configuration

```json
{
  "key": "welcome_message",
  "kind": "configuration",
  "type": "string",
  "description": "Homepage welcome message",
  "values": {
    "development": "Hello Development",
    "staging": "Hello Staging",
    "production": "Welcome"
  },
  "confirmProduction": true
}
```

### Validation rules

Strict discriminated Zod validation based on `kind` (`z.strictObject` on both variants): unexpected fields, client-supplied `actorId`, `ownerId`, `createdAt`, `updatedAt`, and initial `values`/`type` on `feature_flag` requests are rejected.

- `key`: required string matching `^[a-z][a-z0-9_]{0,63}$`.
- `kind`: required literal `"feature_flag"` or `"configuration"`.
- `description`: optional trimmed string, maximum 500 characters (defaults to `""`).
- `type` (`configuration` only): `"string"`, `"number"` or `"boolean"`.
- `values` (`configuration` only): strict object with explicit `development`, `staging` and `production` values matching `type` as actual JSON types (no coercion; finite numbers only; preserves `false`, `0` and `""`).
- `confirmProduction`: required literal boolean `true`.

### Example success response (`201 Created`)

```json
{
  "success": true,
  "data": {
    "setting": {
      "id": "707f1f77bcf86cd7994390cc",
      "projectId": "607f1f77bcf86cd7994390aa",
      "key": "dark_mode",
      "kind": "feature_flag",
      "type": "boolean",
      "description": "Enable dark theme",
      "values": {
        "development": false,
        "staging": false,
        "production": false
      },
      "createdAt": "2026-12-25T12:00:00.000Z",
      "updatedAt": "2026-12-25T12:00:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`, invalid `key`/`kind`/`type`, mismatched JSON types, missing environment value, missing/invalid `confirmProduction`, or unexpected/protected fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `409 SETTING_KEY_ALREADY_EXISTS`: key already exists within this project across either kind (including concurrent duplicate-key errors).
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or transaction failure.

---

## `GET /api/v1/projects/:projectId/settings`

- **Purpose:** Lists all settings for an owned project, sorted ascending by `key`, with optional server-side search and filtering combined using AND semantics. Always returns the full management objects (all three environment values) or an empty array when no records match.
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameter:** `:projectId` must be a valid 24-character hexadecimal MongoDB ObjectId.

### Optional query parameters

Strict Zod query validation rejects unknown parameters, `projectId`/`ownerId` override attempts, nested operator keys (e.g., `search[$ne]`) and repeated array parameters.

| Parameter | Allowed values | Rules |
| --- | --- | --- |
| `search` | String (trimmed, max 64 chars) | Case-insensitive literal substring match on `key`; regex metacharacters are escaped; empty/whitespace-only ignored |
| `kind` | `feature_flag`, `configuration` | Filters by setting kind |
| `environment` | `development`, `staging`, `production` | Required when `state` is set; alone, preserves full management response |
| `state` | `enabled`, `disabled` | Feature flags only (`true`/`false` on selected environment); automatically restricts `kind` to `feature_flag` (excludes boolean configurations); rejected with `kind=configuration` |

### Example requests

```text
GET /api/v1/projects/:projectId/settings
GET /api/v1/projects/:projectId/settings?search=dark&kind=feature_flag
GET /api/v1/projects/:projectId/settings?environment=staging&state=enabled
GET /api/v1/projects/:projectId/settings?environment=production&state=disabled
GET /api/v1/projects/:projectId/settings?search=dark&environment=staging&state=enabled
```

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "settings": [
      {
        "id": "707f1f77bcf86cd7994390cc",
        "projectId": "607f1f77bcf86cd7994390aa",
        "key": "dark_mode",
        "kind": "feature_flag",
        "type": "boolean",
        "description": "Enable dark theme",
        "values": {
          "development": false,
          "staging": true,
          "production": false
        },
        "createdAt": "2026-12-25T12:00:00.000Z",
        "updatedAt": "2026-12-25T12:05:00.000Z"
      }
    ]
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`, unsupported filter values, `state` without `environment`, `kind=configuration` with `state`, unknown/repeated/nested parameters, or `search` over 64 characters.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or server failure.

---

## `GET /api/v1/projects/:projectId/settings/:key`

- **Purpose:** Retrieves a single setting containing all three environment values.
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameters:** valid 24-character hex `:projectId` and valid `:key`.

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "setting": {
      "id": "707f1f77bcf86cd7994390cc",
      "projectId": "607f1f77bcf86cd7994390aa",
      "key": "dark_mode",
      "kind": "feature_flag",
      "type": "boolean",
      "description": "Enable dark theme",
      "values": {
        "development": false,
        "staging": true,
        "production": false
      },
      "createdAt": "2026-12-25T12:00:00.000Z",
      "updatedAt": "2026-12-25T12:05:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId` or `key`.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `404 SETTING_NOT_FOUND`: setting key does not exist in the project.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or server failure.

---

## `PATCH /api/v1/projects/:projectId/settings/:key/value`

- **Purpose:** Updates a single environment value using a targeted `$set: { "values.<environment>": value }` update while preserving sibling environments. Unchanged writes are skipped (no DB write, no `updatedAt` change, no audit event) and still return HTTP `200`.
- **Authentication:** Required (`toggleops_auth` cookie).

### Request body examples

```json
// Staging or development
{
  "environment": "staging",
  "value": true
}

// Production (confirmProduction required)
{
  "environment": "production",
  "value": true,
  "confirmProduction": true
}
```

### Validation rules

- Strict Zod validation (`z.strictObject`): rejects immutable fields (`projectId`, `key`, `kind`, `type`), ownership/actor/timestamp fields and unexpected fields.
- `environment`: `"development"`, `"staging"` or `"production"`.
- `value`: actual JSON `boolean`, `string` or finite `number` matching the setting's declared `type` (preserves `false`, `0` and `""`).
- `confirmProduction`: required literal boolean `true` when `environment === "production"`.

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "setting": {
      "id": "707f1f77bcf86cd7994390cc",
      "projectId": "607f1f77bcf86cd7994390aa",
      "key": "dark_mode",
      "kind": "feature_flag",
      "type": "boolean",
      "description": "Enable dark theme",
      "values": {
        "development": false,
        "staging": true,
        "production": false
      },
      "createdAt": "2026-12-25T12:00:00.000Z",
      "updatedAt": "2026-12-25T12:05:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`/`key`/`environment`, mismatched JSON type, missing/invalid `confirmProduction` for production, or unexpected/immutable fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `404 SETTING_NOT_FOUND`: setting does not exist in the project.
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or transaction failure.

---

## `PATCH /api/v1/projects/:projectId/settings/:key/description`

- **Purpose:** Updates or clears (`""`) a setting's description without modifying environment values or requiring `confirmProduction`. Unchanged descriptions are skipped (no DB write, no `updatedAt` change, no audit event) and return HTTP `200`. Changed descriptions record an audit event with `environments: []`.
- **Authentication:** Required (`toggleops_auth` cookie).

### Request body

```json
{
  "description": "Enable the redesigned dark theme"
}
```

### Validation rules

- Strict Zod validation (`z.strictObject`): only `description` is accepted; immutable, ownership, timestamp and unexpected fields are rejected.
- `description`: required string, trimmed, maximum 500 characters (`""` clears the description).

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "setting": {
      "id": "707f1f77bcf86cd7994390cc",
      "projectId": "607f1f77bcf86cd7994390aa",
      "key": "dark_mode",
      "kind": "feature_flag",
      "type": "boolean",
      "description": "Enable the redesigned dark theme",
      "values": {
        "development": false,
        "staging": true,
        "production": false
      },
      "createdAt": "2026-12-25T12:00:00.000Z",
      "updatedAt": "2026-12-25T12:08:00.000Z"
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`/`key`, non-string/oversized `description`, or unexpected/immutable fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `404 SETTING_NOT_FOUND`: setting does not exist in the project.
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or transaction failure.

---

## `DELETE /api/v1/projects/:projectId/settings/:key`

- **Purpose:** Hard-deletes a setting across all three environments while retaining its audit history (`before`: previous setting snapshot, `after`: `null`).
- **Authentication:** Required (`toggleops_auth` cookie).

### Request body

```json
{
  "confirmProduction": true
}
```

### Validation rules

- Strict Zod validation (`z.strictObject`): requires literal boolean `confirmProduction: true`; rejects missing, `false`, `"true"`, `1`, and unexpected fields.

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "message": "Setting deleted successfully"
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`/`key`, missing or invalid `confirmProduction`, or unexpected fields.
- `400 INVALID_JSON`: malformed JSON request body.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `403 FORBIDDEN_ORIGIN`: disallowed browser origin on a state-changing request.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `404 SETTING_NOT_FOUND`: setting does not exist in the project.
- `413 PAYLOAD_TOO_LARGE`: request body exceeds `100kb`.
- `500 INTERNAL_SERVER_ERROR`: unexpected database or transaction failure.

---

## Read-only history, dashboard and consumer configuration endpoints

All three read-only endpoints inherit `authenticate` and `:projectId` from the project router in a single authentication pass (`401 UNAUTHORIZED` otherwise). User identity is derived exclusively from the authenticated session (`req.user.id`). Path `:projectId` and query parameters are validated strictly before querying MongoDB, and project ownership is verified prior to reading settings, counts or audit history (`404 PROJECT_NOT_FOUND` for missing or inaccessible projects).

Strict Zod query validation rejects unknown parameters, repeated parameters, nested operator keys (e.g., `page[$ne]=1`) and client-supplied `ownerId`, `actorId` or `projectId`.

### Management settings vs. consumer configuration

| Aspect | Management endpoints (`GET /settings`, `GET /settings/:key`) | Consumer endpoint (`GET /config?environment=...`) |
| --- | --- | --- |
| Purpose | Authoring console (inspecting and editing settings) | Read-only demo / playground runtime snapshot |
| Environment scope | Returns all three environments (`development`, `staging`, `production`) | Returns only the single requested environment |
| Payload shape | Array or object with full metadata (`id`, `projectId`, `kind`, `type`, `description`, `values`, timestamps) | Two flat key-value maps: `{ flags, settings }` with actual JSON values only |
| Caching headers | Default API headers | `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Expires: 0` |
| Client-side resilience | N/A | Polling, timeout, in-memory cache and defaults belong in the React consumer |

---

## `GET /api/v1/projects/:projectId/history`

- **Purpose:** Returns audit events belonging exclusively to the authenticated owner's selected project, ordered newest first with deterministic tie-breaking (`createdAt` descending, `_id` descending). History for hard-deleted settings is retained (`before` snapshot, `after: null`). Returns an empty array and `totalPages: 0` when no events exist.
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameter:** `:projectId` must be a valid 24-character hexadecimal MongoDB ObjectId.

### Optional query parameters

| Parameter | Default | Rules |
| --- | --- | --- |
| `page` | `1` | Positive safe integer string matching `^[1-9]\d*$`; offset `(page - 1) * limit` must be a safe integer |
| `limit` | `20` | Positive safe integer string matching `^[1-9]\d*$`, maximum `100` |

### Response schema and sanitization

- `events[]`: `{ id, projectId, actor, key, action, environments, before, after, createdAt }`
  - `actor`: `{ id, name, email }` for populated users (omitting `passwordHash`, tokens and internal metadata), `{ id }` for unpopulated references, or `null` if the referenced user no longer exists.
  - `before` / `after`: independent `{ key, kind, type, description, values }` snapshots (preserving `false`, `0` and `""`) or `null` (`created` has `before: null`; `deleted` has `after: null`).
  - `createdAt`: server-generated ISO-8601 timestamp string.
- `pagination`: `{ total, page, limit, totalPages }` (`totalPages` is `0` when `total === 0`, otherwise `Math.ceil(total / limit)`).

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "events": [
      {
        "id": "807f1f77bcf86cd799439001",
        "projectId": "607f1f77bcf86cd7994390aa",
        "actor": {
          "id": "507f1f77bcf86cd799439011",
          "name": "Ada Lovelace",
          "email": "ada.lovelace@example.com"
        },
        "key": "dark_mode",
        "action": "updated",
        "environments": ["staging"],
        "before": {
          "key": "dark_mode",
          "kind": "feature_flag",
          "type": "boolean",
          "description": "Enable dark theme",
          "values": {
            "development": false,
            "staging": false,
            "production": false
          }
        },
        "after": {
          "key": "dark_mode",
          "kind": "feature_flag",
          "type": "boolean",
          "description": "Enable dark theme",
          "values": {
            "development": false,
            "staging": true,
            "production": false
          }
        },
        "createdAt": "2026-12-25T12:05:00.000Z"
      }
    ],
    "pagination": {
      "total": 1,
      "page": 1,
      "limit": 20,
      "totalPages": 1
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`, invalid/non-positive/leading-zero/decimal pagination values, `limit > 100`, safe-integer offset overflow, or unexpected/repeated/nested query parameters.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `500 INTERNAL_SERVER_ERROR`: sanitized unexpected database or server failure.

---

## `GET /api/v1/projects/:projectId/dashboard`

- **Purpose:** Returns an owner-scoped overview for the selected project and environment: total owned projects, feature flag counts (`total`, `enabled`, `disabled`), configuration count (`total`), and the five most recent audit events (reusing the same audit event serializer and deterministic ordering as `/history`). Boolean configurations are excluded from feature flag counts, and `enabled + disabled === total` for feature flags. Empty projects return zero counts and `recentChanges: []`.
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameter:** `:projectId` must be a valid 24-character hexadecimal MongoDB ObjectId.

### Required query parameters

| Parameter | Allowed values | Rules |
| --- | --- | --- |
| `environment` | `development`, `staging`, `production` | Required; no default |

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "environment": "staging",
    "projectCount": 3,
    "counts": {
      "featureFlags": {
        "total": 4,
        "enabled": 2,
        "disabled": 2
      },
      "configurations": {
        "total": 3
      }
    },
    "recentChanges": []
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`, missing/invalid `environment`, or unexpected/repeated/nested query parameters.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `500 INTERNAL_SERVER_ERROR`: sanitized unexpected database or server failure.

---

## `GET /api/v1/projects/:projectId/config`

- **Purpose:** Returns a minimal, read-only runtime configuration snapshot for the selected project and environment, separating feature flags (`data.flags`) from typed configuration settings (`data.settings`). Only the requested environment is projected from MongoDB; actual JSON types and falsy values (`false`, `0`, `""`) are preserved. Audit history, actor data, ownership fields, IDs, descriptions, types and timestamps are never exposed. Empty projects return `{ "flags": {}, "settings": {} }`.
- **Authentication:** Required (`toggleops_auth` cookie).
- **Path parameter:** `:projectId` must be a valid 24-character hexadecimal MongoDB ObjectId.
- **Response headers:** Sets `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache` and `Expires: 0` on responses from the config router (including validation, not-found and error responses) to prevent unwanted browser caching during consumer polling.
- **Safe key handling:** Builds `flags` and `settings` using null-prototype objects (`Object.create(null)`) and validates keys against `SETTING_KEY_REGEX`, so valid persisted keys such as `constructor` and `prototype` are returned safely without prototype pollution.

### Required query parameters

| Parameter | Allowed values | Rules |
| --- | --- | --- |
| `environment` | `development`, `staging`, `production` | Required; no default |

### Example success response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "flags": {
      "dark_mode": true,
      "maintenance_mode": false
    },
    "settings": {
      "welcome_message": "Welcome Tester",
      "max_upload_size": 50,
      "show_banner": true
    }
  }
}
```

### Possible error responses

- `400 VALIDATION_ERROR`: invalid `projectId`, missing/invalid `environment`, or unexpected/repeated/nested query parameters.
- `401 UNAUTHORIZED`: missing, invalid or expired authentication cookie.
- `404 PROJECT_NOT_FOUND`: project does not exist or belongs to another user.
- `500 INTERNAL_SERVER_ERROR`: sanitized unexpected database or server failure.
