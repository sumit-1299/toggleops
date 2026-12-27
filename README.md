# ToggleOps

A centralized feature flag and runtime configuration management platform built with the MERN stack.

ToggleOps lets developers manage environment-specific feature flags and typed configuration settings across `development`, `staging` and `production` without redeploying applications. It pairs an authenticated management console with a read-only Consumer Playground that polls for updates and degrades gracefully during API outages.

## Problem Statement

Hard-coded feature toggles and configuration values force teams to redeploy services for routine runtime changes and make staging validation risky. Without isolation between environments, explicit confirmation for production mutations, or audit history, configuration edits can easily cause unintended outages.

## Proposed Solution and Intended Users

ToggleOps provides a private, owner-scoped workspace for individual developers and small engineering teams testing feature rollouts:

- **Developers / project owners** manage multiple projects, toggle feature flags per environment, edit typed configuration values (`boolean`, `string`, `number`), confirm production-impacting changes explicitly and inspect transactional audit history.
- **Demo / consumer views** poll a minimal read-only configuration endpoint (`GET /api/v1/projects/:projectId/config?environment=...`) and fall back cleanly to in-memory cached snapshots or safe defaults when the API is unavailable.

## Key Features

- **Authentication & session isolation:** Registration, login, session restoration and logout using `HttpOnly`, `SameSite=Lax` JWT cookies (`HS256`), `bcrypt` (cost `12`) hashing, email normalization and strict owner-scoped queries.
- **Multi-project workspace:** Create, list, rename and update descriptions of owner-scoped projects with case-insensitive per-owner uniqueness (`normalizedName`).
- **Environment-specific feature flags:** Create boolean flags (initialized to `false` across all environments), search by key, filter by state (`enabled`/`disabled`), toggle per environment and edit/clear descriptions.
- **Typed runtime configurations:** Create and update `boolean`, `string` and finite `number` settings with strict JSON type enforcement (no coercion; preserves `false`, `0` and `""`).
- **Production change safeguards:** Explicit `confirmProduction: true` required in both UI confirmation dialogs and server-side validation for creation, `production` value updates and cross-environment deletion.
- **Transactional audit logging:** Setting mutations and `auditlogs` entries execute in the same MongoDB transaction; hard deletions retain the previous snapshot (`before` snapshot, `after: null`).
- **Project overview dashboard:** Real owner project count, per-environment enabled/disabled flag counts, configuration count, distribution bar and five most recent project-wide changes.
- **Paginated audit history:** Chronological, expandable before/after diffs with server-side pagination (`10`, `20` or `50` events per page) and URL-persisted state.
- **Resilient Consumer Playground:** Polls every `10s` with a `5s` timeout, renders an interactive checkout preview and JSON inspector, clearly distinguishes `LIVE`, `CACHED` and `DEFAULTS`, and includes safe API outage simulation and cold-start cache clearing.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 8, React Router 7, TanStack Query 5, React Hook Form, Zod 4, Tailwind CSS 4, Lucide React, Sonner |
| Typography | Locally bundled `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono` |
| Backend | Node.js `v24.24.0` (ES modules), Express 5, Zod 4, Helmet, CORS, `cookie-parser`, `dotenv` |
| Security & Auth | `jsonwebtoken` (`HS256` JWT in `HttpOnly` cookie), `bcrypt` (cost `12`), origin verification on state-changing requests |
| Database | MongoDB (replica set required for transactions), Mongoose 9 |
| Testing | Vitest (`v4.1.12` server, `v5.1.2` client), Supertest, jsdom, React Testing Library |
| Code Quality | ESLint 10, Prettier 3 |

## Application Architecture

```mermaid
flowchart TD
  User["Authenticated User (Browser)"] --> Console["React Management Console"]
  User --> Playground["React Consumer Playground"]
  Console -->|"Credentials (HttpOnly cookie)"| API["Express 5 REST API (/api/v1)"]
  Playground -->|"Poll every 10s (5s timeout)"| ConfigRoute["Read-only Config Route"]
  ConfigRoute --> Auth["Authenticate and Verify Ownership"]
  API --> Auth
  Auth --> Services["Auth, Project, Setting, History, Dashboard, Config Services"]
  Services -->|"Transactions for setting writes + audit logs"| DB[("MongoDB (Replica Set)")]
  Playground --> Fallback["In-Memory Cache + Safe Defaults (LIVE / CACHED / DEFAULTS)"]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the end-to-end mutation walkthrough and consumer resilience design.

## Repository Structure

```text
toggleops/
├── .nvmrc                          # Node.js version (v24.24.0)
├── client/                         # React + Vite frontend
│   ├── .env.example                # VITE_API_BASE_URL placeholder
│   ├── src/
│   │   ├── app/                    # Providers, router, theme, query client
│   │   ├── components/             # Layout shell (AppLayout) and UI primitives
│   │   ├── features/               # auth, projects, dashboard, settings, history, playground
│   │   ├── hooks/                  # Shared hooks
│   │   ├── lib/                    # Fetch API client, theme helpers, utilities
│   │   ├── pages/                  # Route-level page components
│   │   ├── styles/                 # Tailwind CSS v4 tokens and base styles
│   │   └── test/                   # Vitest + RTL setup
│   └── package.json
├── server/                         # Express + Mongoose backend
│   ├── .env.example                # Safe server configuration placeholders
│   ├── scripts/                    # Standalone manual live verification scripts
│   ├── src/
│   │   ├── config/                 # Environment validation and DB connection
│   │   ├── controllers/            # HTTP request/response handlers
│   │   ├── middleware/             # Auth, origin checks, error handling
│   │   ├── models/                 # User, Project, Setting, AuditLog schemas
│   │   ├── routes/                 # Express route modules
│   │   ├── services/               # Business logic and transaction helpers
│   │   ├── utils/                  # AppError, JWT helpers, shared utils
│   │   └── validators/             # Strict Zod request/query validators
│   ├── tests/                      # 13 Vitest + Supertest suites (279 tests)
│   └── package.json
└── docs/                           # Requirements, architecture, API, DB, testing, Code0 log
    └── screenshots/                # 9 application screenshots embedded in README.md
```

## Database Design

ToggleOps uses four MongoDB collections managed with Mongoose (see [docs/DATABASE.md](docs/DATABASE.md)):

| Collection | Key Fields | Indexes |
| --- | --- | --- |
| `users` | `name`, normalized `email`, `passwordHash`, `createdAt` | Unique `email` |
| `projects` | `ownerId`, `name`, `normalizedName`, `description`, `createdAt`, `updatedAt` | Unique `(ownerId, normalizedName)` |
| `settings` | `projectId`, `key`, `kind`, `type`, `description`, `values`, `createdAt`, `updatedAt` | Unique `(projectId, key)` |
| `auditlogs` | `projectId`, `actorId`, `key`, `action`, `environments`, `before`, `after`, `createdAt` | `(projectId, createdAt descending)` |

Setting values (`development`, `staging`, `production`) are embedded on each `settings` document and updated with targeted `$set` paths (e.g. `{ "values.staging": true }`) so sibling environments are never overwritten.

## Authentication and Ownership Model

- Passwords are stored as `bcrypt` hashes (cost `12`) and never trimmed or altered (12 characters minimum, 72 UTF-8 bytes maximum).
- `POST /api/v1/auth/login` sets an `HttpOnly`, `SameSite=Lax` cookie (`toggleops_auth`; `Secure` in production) containing an `HS256` JWT with `sub`, `iss`, `aud` and `exp`.
- Tokens are never returned in response bodies or stored in `localStorage` or `sessionStorage`.
- All project, settings, history, dashboard and config routes derive `ownerId` and `actorId` exclusively from the verified session. Nonexistent and cross-owner projects both return `404 PROJECT_NOT_FOUND`.
- State-changing browser requests enforce origin verification (`403 FORBIDDEN_ORIGIN` on disallowed `Origin`, cross-origin `Referer` or `Sec-Fetch-Site: cross-site`).

## Environment Isolation

- Every setting defines explicit values for `development`, `staging` and `production`.
- Value updates target a single environment; sibling environments remain unchanged.
- Keys match `^[a-z][a-z0-9_]{0,63}$` and are unique per project across both `feature_flag` and `configuration` kinds.
- `kind` and `type` are immutable after creation; `confirmProduction: true` is enforced on the server for creation, `production` value updates and hard deletion across environments.

## Transactional Audit Logging

Every committed setting creation, value update, description update or hard deletion writes its corresponding `auditlogs` document inside the same MongoDB transaction via `runInTransaction` (`session.withTransaction()`). If either step fails, the transaction aborts and preserves the prior state and `updatedAt`. Unchanged writes are skipped and generate no audit event.

- **Created:** `before: null`, `after: snapshot` (all three environments)
- **Updated value:** `environments: [env]`, independent `before`/`after` snapshots
- **Updated description:** `environments: []`, independent `before`/`after` snapshots
- **Deleted:** hard-deletes setting, retains `before: snapshot` and `after: null`

## Consumer Configuration Resilience

The Consumer Playground reads `GET /api/v1/projects/:projectId/config?environment=...`, which returns only `{ flags, settings }` with `Cache-Control: no-store` headers and null-prototype maps (safely supporting valid keys such as `constructor` and `prototype`).

- Fetches immediately on mount/environment change, then polls every **10 seconds** with a **5-second** timeout.
- Prevents overlapping requests, aborts in-flight requests on unmount or scope change, and discards stale responses.
- Keeps validated snapshots purely in memory, partitioned by `(userId, projectId, environment)` in TanStack Query (cleared on logout and active-user `401`).
- Displays three clear states:
  - **`LIVE`:** Latest validated response from the API.
  - **`CACHED`:** Network failure, timeout, `5xx`, malformed response or simulated outage when a valid snapshot exists for the current `(userId, projectId, environment)`.
  - **`DEFAULTS`:** Same outage condition with no cached snapshot for that environment (light theme, maintenance off, `welcome_message: "Welcome"`).
- Non-outage client/authorization errors (`400`, `401`, `403`, `404`) always take precedence over `isSimulatedOutage`, malformed-response fallback and cached snapshots.
- Valid empty snapshots (`{ flags: {}, settings: {} }`) replace previous snapshots completely so deleted keys revert to defaults.

## Setup and Installation

### Prerequisites

- **Node.js `v24.24.0`** (see [.nvmrc](.nvmrc); `engines: ">=24 <25"`)
- **npm** (bundled with Node.js)
- **MongoDB replica set or Atlas cluster** (standalone MongoDB does **not** support multi-document transactions required by setting mutations)

### 1. Clone and install dependencies

```bash
git clone https://github.com/sumit-1299/toggleops.git
cd toggleops

# Use Node.js version from .nvmrc (if using nvm)
nvm use

cd server && npm install
cd ../client && npm install
```

### 2. Configure environment variables

Copy the example templates and replace placeholders with your local values. Never commit real `.env` files or secrets.

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

`server/.env.example`:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/toggleops?retryWrites=true&w=majority
JWT_SECRET=<replace-with-a-random-secret-at-least-32-bytes>
JWT_EXPIRES_IN=1h
```

`client/.env.example`:

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

### 3. Run backend and frontend in separate terminals

**Terminal 1 — Backend API:**

```bash
cd server
npm run dev
```

**Terminal 2 — Frontend Console:**

```bash
cd client
npm run dev
```

### Local URLs

| Service | URL |
| --- | --- |
| Frontend console | `http://localhost:5173` |
| Backend API base | `http://localhost:5000/api/v1` |
| Health check | `http://localhost:5000/api/v1/health` |
| Readiness check (MongoDB ping) | `http://localhost:5000/api/v1/ready` |
| Production preview (`cd client && npm run preview`) | `http://localhost:4173` |

## Testing and Verification Commands

All automated tests run with mocked Mongoose models (backend) and mocked `fetch` responses (frontend) — no live database or `.env` is required.

```bash
# Backend (from server/)
npm run lint
npm run format:check
npm test

# Frontend (from client/)
npm run lint
npm run format:check
npm test
npm run build
```

Verified automated results on Node.js `v24.24.0`:

| Suite | Files | Passed | Failed |
| --- | --- | --- | --- |
| Backend (`server/`) | 13 | 279 | 0 |
| Frontend (`client/`) | 20 | 215 | 0 |
| **Total** | **33** | **494** | **0** |

See [docs/TESTING.md](docs/TESTING.md) for the complete breakdown of all 33 test files, previously recorded live MongoDB Atlas checks and standalone verification scripts.

## Major Application Workflows

1. **Authenticate:** Register at `/register`, sign in at `/login` and land on `/dashboard`.
2. **Manage projects:** Create a project, switch projects from the sidebar selector and rename or edit descriptions.
3. **Overview dashboard:** Inspect real owned project count, per-environment flag/configuration counts, enabled/disabled distribution bar and recent project-wide activity.
4. **Feature flags & configurations:** Search by key, filter flags by state/environment, create flags or typed settings with explicit production confirmation, update values (with confirmation for `production`), edit/clear descriptions and permanently delete with exact-key confirmation.
5. **Audit history:** Review chronological, expandable before/after diffs with server-side pagination (`?page=&limit=`).
6. **Consumer playground:** Preview live runtime configuration across environments and verify polling, outage fallback and recovery.

## Reproducing the Consumer Resilience Demo

1. Sign in and create a project (e.g. `Checkout Demo`).
2. Open **Feature Flags**, click **Create feature flag**, enter key `dark_mode`, confirm production creation and submit.
3. Toggle `dark_mode` **ON** in **Development** (no production confirmation required).
4. Open **Consumer Playground** (`/projects/:projectId/playground?environment=development`).
5. Observe the **`LIVE`** badge, the dark preview theme (independent of console theme) and `dark_mode: true` in the JSON inspector.
6. Click **Simulate API outage** → observe **`CACHED`** (last valid snapshot remains active; dark preview stays on).
7. Click **Clear cached snapshot** → observe **`DEFAULTS`** (safe defaults take over: light preview theme, maintenance off, `Welcome`).
8. Click **Stop outage simulation** → observe automatic recovery to **`LIVE`** with the inline recovery banner.
9. To verify live polling, open **Feature Flags** in a second browser tab, toggle `dark_mode` in **Development**, and return to the **Consumer Playground** tab — the preview updates automatically on the next 10-second poll without reloading.

## API Overview

All endpoints are served under `/api/v1`. Refer to [docs/API.md](docs/API.md) for full request schemas, validation rules, error codes and example payloads.

| Area | Endpoints |
| --- | --- |
| Health | `GET /health`, `GET /ready` |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` |
| Projects | `POST /projects`, `GET /projects`, `GET /projects/:id`, `PATCH /projects/:id` |
| Settings & Flags | `POST /projects/:projectId/settings`, `GET /projects/:projectId/settings`, `GET /projects/:projectId/settings/:key`, `PATCH /projects/:projectId/settings/:key/value`, `PATCH /projects/:projectId/settings/:key/description`, `DELETE /projects/:projectId/settings/:key` |
| Read-only Views | `GET /projects/:projectId/history`, `GET /projects/:projectId/dashboard`, `GET /projects/:projectId/config?environment=...` |

## Screenshots and Demonstration

### Authentication and Project Workspace

![ToggleOps split-screen login page with interactive feature flag preview](docs/screenshots/01-login-split-screen.png)

*Split-screen sign-in experience with an interactive example preview (`STAGING` selected) and email/password authentication.*

<details>
<summary>View project workspace, feature flags, configurations and audit history</summary>

#### Projects Workspace (`/dashboard`)

![ToggleOps projects workspace displaying the Payment Service card](docs/screenshots/02-project-overview-dashboard.png)

*Authenticated application shell with sidebar navigation, project selector and the `Payment Service` project card.*

#### Feature Flags Console

![Feature Flags table showing dark_mode enabled in DEV and STAGING and disabled in PROD](docs/screenshots/03-feature-flags-table.png)

*Environment-specific boolean toggles for `dark_mode` across `DEV`, `STAGING` and `PROD` with search and state filtering.*

#### Production-Confirmed Configuration Creation

![Create configuration dialog showing type selector, initial environment values and unchecked production confirmation checkbox](docs/screenshots/04-production-confirmation-dialog.png)

*Creating a typed configuration requires selecting `String`, `Number` or `Boolean`, setting initial values per environment and checking explicit production confirmation.*

#### Typed Configurations Table

![Configurations table showing max_upload_size with empty string values preserved across all environments](docs/screenshots/05-configurations-typed-values.png)

*`max_upload_size` (`string`) preserving explicit `empty string` values across `DEV`, `STAGING` and `PROD`, with confirmation toast.*

#### Audit History Diff View

![Expanded Audit History timeline showing created max_upload_size snapshot and updated dark_mode before/after diff](docs/screenshots/06-audit-history-diff.png)

*Project-wide chronological audit log (`4 events`) showing an expanded `CREATED` snapshot and `UPDATED` before/after diff (`OFF` → `ON` in `DEV`).*

</details>

### Consumer Resilience Walkthrough (`LIVE` → `CACHED` → `DEFAULTS`)

![Consumer Playground in LIVE state with dark checkout preview and JSON inspector](docs/screenshots/07-playground-live.png)

*1. **`LIVE` state:** `dark_mode: true` in `DEVELOPMENT` applies the dark checkout preview theme independently of the console, alongside `max_upload_size: ""` in the JSON inspector.*

![Consumer Playground in CACHED fallback state during simulated API outage](docs/screenshots/08-playground-cached-outage.png)

*2. **`CACHED` fallback:** Clicking **Simulate API outage** stops requests and retains the last validated snapshot in memory (`STAGING`), clearly displaying the fallback banner and last-synced timestamp.*

![Consumer Playground in DEFAULTS fallback state after clearing cached snapshot](docs/screenshots/09-playground-defaults.png)

*3. **`DEFAULTS` fallback:** Clearing the cached snapshot during the outage switches to safe application defaults (light preview theme, `maintenance_mode: false`, `welcome_message: "Welcome"`).*

## AI-Assisted Development Experience

ToggleOps used **Code0** (VS Code Extension) for three focused review activities documented in [docs/CODE0_EXPERIENCE.md](docs/CODE0_EXPERIENCE.md). Every recommendation was evaluated independently against documentation, MongoDB/Mongoose behaviour and source code before adoption:

| Activity | Task | Code0 Contribution | Independent Verification | Decision / Outcome |
| --- | --- | --- | --- | --- |
| Activity 1 | Architecture & requirements review | Reviewed `REQUIREMENTS.md`, `ARCHITECTURE.md` and `DATABASE.md`; proposed `confirmProduction: true`, transactions, hard delete with audit retention and owner-scoped uniqueness | Checked requirements, fixed README/Markdown issues and ran `git diff HEAD --check` | Retained four-collection design, simplified confirmation to single `confirmProduction: true`, refined `normalizedName` and cache partitioning |
| Activity 2 | Transaction helper review (`runInTransaction`) | Questioned explicit `session` propagation, custom retry loop and cleanup/error propagation tests | Checked Mongoose/MongoDB driver docs, prior live rollback script (`10` checks) and `setting.test.js` | Kept `session` passing and `session.withTransaction()` unchanged; kept error-identity and awaited `endSession()` regression tests |
| Activity 3 | Consumer fallback & resilience review (`playgroundFallback.js`) | Flagged null-map access, empty snapshot handling and broad `TypeError` outage check; suggested regression tests | Inspected `playgroundFallback.js`, `playgroundApi.js`, `apiClient.js`, `API.md` and ran `215` frontend tests | Rejected null-map and empty-snapshot false positives; removed raw `TypeError` branch; independently found and fixed `4xx` precedence over `isSimulatedOutage` |

Additional AI assistance from **Google Antigravity** and **ChatGPT** was used for planning, implementation, debugging, documentation and verification support. Their work is distinct from Code0's three review activities recorded in [docs/CODE0_EXPERIENCE.md](docs/CODE0_EXPERIENCE.md).

## Engineering Decisions and Trade-Offs

- **Embedded 3-environment values:** Keeps comparisons atomic and simple with targeted `$set` updates, trading off dynamic custom environments.
- **Hard delete with retained audit snapshots:** Removes deleted keys cleanly from runtime queries while preserving full forensic history (`before` snapshot, `after: null`).
- **In-memory consumer cache:** Ensures zero persistent stale data or token/config leakage across reloads, trading off persistence across full page refreshes.
- **HttpOnly cookie JWT auth:** Protects tokens from XSS/JavaScript access, trading off immediate server-side revocation on logout.
- **Pure fallback selection function:** Isolating `resolveConsumerConfigState` and `isClientOrAuthError` keeps outage/authorization precedence independently testable without timers or React state.

## Known Limitations

Key MVP constraints (full list in [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)):

- Stateless logout clears the cookie but cannot revoke a previously copied JWT before `exp`.
- No auth rate limiting, MFA, email verification, password reset or RBAC.
- Consumer cache is strictly in-memory (lost on reload) and has no maximum cache age warning yet.
- Production Vite build emits a chunk-size advisory (`~748 kB` minified single JS bundle; route-level code splitting deferred).
- Project deletion is intentionally not implemented in the MVP.
- Automated tests use mocked Mongoose/fetch layers; live Atlas checks and end-to-end browser checks are manual.

## Future Improvements

- Route-level code splitting to eliminate the Vite chunk-size advisory.
- Maximum cache age warnings in the Consumer Playground.
- Auth rate limiting, refresh tokens / server-side revocation and RBAC.
- Custom environments, percentage rollouts and webhook/SSE push updates.
- Automated end-to-end browser tests (e.g. Playwright) against an ephemeral replica-set database.

## Documentation

- [Software Requirements](docs/REQUIREMENTS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE.md)
- [API Reference](docs/API.md)
- [Testing Guide](docs/TESTING.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Code0 Experience Log](docs/CODE0_EXPERIENCE.md)

## Author

**Sumit Chaurasia** — [GitHub](https://github.com/sumit-1299)
