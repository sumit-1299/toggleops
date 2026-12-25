# ToggleOps API reference

Phase 4 backend • Currently implemented endpoints only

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
