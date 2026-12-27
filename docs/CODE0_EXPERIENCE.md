# AI-Assisted Development Experience

## Overview

This log documents completed AI-assisted engineering activities for ToggleOps. All AI-generated recommendations are reviewed against project requirements before adoption, and only completed work is recorded here.

## Activity 1 — Architecture and Database Design Review

### Objective

Verify consistency across [REQUIREMENTS.md](REQUIREMENTS.md), [ARCHITECTURE.md](ARCHITECTURE.md) and [DATABASE.md](DATABASE.md) before application implementation.

### Tools Used

- Code0 VS Code Extension
- OpenRouter
- Google Antigravity (supplementary review)

### Code0 Contribution

Code0 reviewed the existing project documentation and proposed updates covering:

- Explicit server-side production confirmation (`confirmProduction: true`) and mandatory ownership checks
- MongoDB transactions covering setting mutations and audit inserts
- Hard deletion with retained audit history (`before` snapshot, `after: null`)
- Strict Zod request validation (HTTP 400), server-generated timestamps and email normalization
- Owner-scoped project name uniqueness and compound indexing recommendations.
- Deferring maximum cache age warnings as a future enhancement

### Engineering Decisions

- **Rejected multi-stage confirmation:** A proposed multi-stage confirmation workflow was simplified to a single explicit server-side `confirmProduction: true` check appropriate for the MVP.
- **Preserved schema scope:** Retained the four MongoDB collections (`users`, `projects`, `settings`, `auditlogs`) with no additional collections or dependencies.
- **Deferred speculative indexes:** Additional database indexes without a demonstrated query requirement were omitted.

### Verification and Corrections

- Evaluated Code0's recommendations against the original functional requirements.
- Identified an incorrect reference to the README.
- Code0 attempted to execute a descriptive verification instruction as a shell command, exiting with code 127.
- Ran a supplementary review with Google Antigravity against `git diff HEAD`, which:
  - Refined project name uniqueness to preserve `name` for display, derive `normalizedName` server-side via `trim().toLowerCase()` on create and rename, enforce `(ownerId, normalizedName)` (409 on same-owner duplicates) and allow identical names across different owners.
  - Aligned consumer cache partitioning (`user`, `project` and `environment`) between `REQUIREMENTS.md` and `ARCHITECTURE.md`.
  - Fixed `DATABASE.md` so actor identity is derived from the authenticated session while timestamps are server-generated, and aligned `ARCHITECTURE.md`'s hard-deletion audit payload notes and verification plan.
  - Removed a duplicated transaction-rollback check in `DATABASE.md` and corrected Markdown issues (missing trailing `|` on `R09` in `REQUIREMENTS.md`, missing blank line after the collections table and misplaced email-normalization note in `DATABASE.md`).
- Validated the finalized documentation diff with `git diff HEAD --check` (passed, exit code 0) and `git diff HEAD --stat` (3 files, +23/−15).

### Outcome

The design documentation baseline is now internally consistent across the four collections and core MVP invariants. At the time of Activity 1 (prior to application implementation), automated testing and runtime verification had not yet been performed.

## Activity 2 — Transaction Helper Review and Verification

### Objective

Review `runInTransaction` in [setting.service.js](../server/src/services/setting.service.js) for session propagation, retry correctness, error propagation and session cleanup.

### Code0 Contribution

Code0 reviewed the `runInTransaction` helper and raised two concerns plus one verification recommendation:

- Passing the `session` object explicitly into `work(session)`
- Absence of explicit application-level transaction retry logic
- Verifying that `session.endSession()` is awaited once and that non-duplicate errors propagate unchanged

### Recommendations Evaluated

- **Explicit session propagation:** Checked against the [Mongoose transactions documentation](https://mongoosejs.com/docs/transactions.html).
- **Application-level retry loop:** Checked against the [MongoDB Node.js driver transactions documentation](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/).
- **Session cleanup and error propagation verification:** Checked against existing mocked tests in [setting.test.js](../server/tests/setting.test.js).

### Engineering Decisions

- **Retained explicit session propagation:** Database operations participating in a MongoDB transaction require the active `session`, so passing `session` to `work(session)` is necessary and intentional.
- **Retained `session.withTransaction()` without custom retry logic:** The MongoDB driver's `withTransaction()` already handles eligible transient transaction errors and commit retries; adding a custom retry loop would duplicate driver behaviour.
- **Accepted verification recommendation:** Kept error propagation and awaited session cleanup explicitly covered in automated tests without exporting private helpers.

### Independent Verification

- **Prior live rollback evidence (performed before the Code0 review):** Executed [verify-transaction-rollback.js](../server/scripts/verify-transaction-rollback.js) against a dedicated isolated test database (`toggleops_rollback_test`) using a real MongoDB transaction and a simulated application-level `AuditLog.create` failure. Confirmed that the staging mutation was visible inside the active transaction, original values and `updatedAt` were preserved after abort, the audit event count remained unchanged, and a subsequent recovery transaction succeeded (`10` checks passed, `0` cleanup failures). This script does not test real transient driver retries or MongoDB server crashes.
- **Automated unit tests:** Existing tests in `server/tests/setting.test.js` already covered mutation failure, audit failure, commit failure, retry snapshot reset and `session.endSession()` call counts. Added one focused regression test verifying exact error-instance identity (`rejects.toBe`) and that `session.endSession()` is awaited exactly once before settlement.

### Outcome

`runInTransaction` remained unchanged. Explicit session passing and `session.withTransaction()` retry handling were retained as documented, and non-duplicate error propagation plus awaited single-call session cleanup are explicitly covered by automated tests.

## Activity 3 — Consumer Configuration Fallback and Resilience Review

### Objective

Independently evaluate Code0's review of the Consumer Playground fallback logic in [playgroundFallback.js](../client/src/features/playground/playgroundFallback.js) against the actual implementation in [playgroundApi.js](../client/src/features/playground/playgroundApi.js), [usePlaygroundConfig.js](../client/src/features/playground/usePlaygroundConfig.js), [apiClient.js](../client/src/lib/apiClient.js) and the consumer configuration contract in [API.md](API.md).

### Code0 Contribution

Code0 reviewed the fallback module (it did not implement the Consumer Playground) and raised three findings plus regression test recommendations:

- `resolvePreviewEntry` may throw when `map` is `null`.
- Empty configuration snapshots may incorrectly be discarded.
- `isOutageError` classifies every `TypeError` as an outage.
- Add regression tests covering missing cache, null map handling and unauthorized responses with cached data.

### Recommendations Evaluated

- **Null map access in `resolvePreviewEntry`:** Inspected `const hasOwn = Boolean(map) && typeof map === 'object' && Object.hasOwn(map, key);` in `playgroundFallback.js`.
- **Empty configuration snapshots:** Checked `API.md`, `parseConsumerConfigResponse` in `playgroundApi.js` and `hasCache` in `resolveConsumerConfigState`.
- **Broad `TypeError` outage classification:** Checked how `createApiClient` in `apiClient.js` normalizes `fetch` rejections before errors reach `playgroundFallback.js`.
- **Regression test coverage:** Checked existing unit and integration tests in [playgroundApi.test.js](../client/src/features/playground/playgroundApi.test.js) and [playgroundPage.test.jsx](../client/src/features/playground/playgroundPage.test.jsx).

### Accepted and Rejected Findings

- **Rejected — `resolvePreviewEntry` throwing on `null`:** `Boolean(null)` evaluates to `false`, short-circuiting the `&&` expression before `Object.hasOwn(map, key)` executes. `resolveCheckoutPreviewValues` passes `config?.flags ?? null` and `config?.settings ?? null` and safely returns explicit defaults with `origin: 'default'`.
- **Rejected — Empty configuration snapshots discarded:** Per `API.md`, a valid empty project response contains `{ flags: {}, settings: {} }`, and `parseConsumerConfigResponse` returns two truthy null-prototype objects. Both `resolveConsumerConfigState`'s `hasCache` check and the playground cache treat `{ flags: {}, settings: {} }` as a valid snapshot (while rejecting bare `{}` lacking `flags` and `settings`, which is not a valid configuration snapshot).
- **Accepted — Overly broad `TypeError` check in `isOutageError`:** `createApiClient` already catches `fetch` failures (including `TypeError('Failed to fetch')`) and normalizes them into `ApiError` instances (`NETWORK_ERROR`, `TIMEOUT` or `ABORTED`). Keeping `return error instanceof TypeError;` mistakenly classified unrelated programming `TypeError`s as outages and masked them with fallback data. Removed the `TypeError` branch so only normalized `ApiError` outage failures (`NETWORK_ERROR`, `TIMEOUT`, `SIMULATED_OUTAGE`, `INVALID_RESPONSE` and HTTP `5xx`) trigger fallback.
- **Accepted (independently identified, not raised by Code0) — Authorization and client-error precedence over outage simulation:** In `resolveConsumerConfigState`, `isSimulatedOutage` previously ran before checking whether `error` was an explicit HTTP `4xx` error (`400`, `401`, `403`, `404`), and `isOutageError` did not exclude `4xx` errors that carried `code: 'INVALID_RESPONSE'`. Similarly, `effectiveError` and `toggleSimulatedOutage` in `usePlaygroundConfig.js` allowed `simulatedOutage` to mask an active `4xx` error. Added `isClientOrAuthError` (`ApiError` with status `400`–`499`) and enforced it first in `isOutageError`, `resolveConsumerConfigState` and `usePlaygroundConfig.js` so `400`, `401`, `403` and `404` responses cannot be overridden by simulation, malformed-response classification or cached configuration.
- **Accepted — Targeted regression tests:** Expanded `playgroundApi.test.js` to explicitly cover null/missing maps, valid empty vs bare `{}` snapshots, generic `Error` and unrelated `TypeError`, normalized `fetch` `NETWORK_ERROR`, HTTP `400`/`401`/`403`/`404` with cache and `isSimulatedOutage: true` (including `INVALID_RESPONSE` code on `401`/`403`), and recovery to `live`.

### Independent Verification

- Automated checks run in `client/` under Node `v24.24.0` (from `.nvmrc`) after the fixes and tests:
  - `npm run lint` (`eslint .`): passed (0 errors, 0 warnings).
  - `npm run format:check` (`prettier --check .`): passed.
  - `npm test` (`vitest run`): passed (`20` test files, `215` tests passed — all `208` existing tests preserved plus `7` new regression tests).
  - `npm run build` (`vite build`): passed (`463ms`; existing Vite `>500 kB` minified JS chunk advisory unchanged).
  - `git diff --check`: passed.
- No manual browser verification was performed in this environment.

### Final Engineering Decisions

- Left `resolvePreviewEntry` and valid empty-snapshot handling unchanged after confirming both already satisfied the contract.
- Removed the raw `TypeError` outage fallback while preserving genuine normalized network, timeout, simulated outage, malformed-response and `5xx` fallback behaviour.
- Added and enforced `isClientOrAuthError` ahead of `isSimulatedOutage`, `INVALID_RESPONSE` and cached fallback in both `playgroundFallback.js` and `usePlaygroundConfig.js`.
