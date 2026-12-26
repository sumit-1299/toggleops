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

The design documentation baseline is now internally consistent across the four collections and core MVP invariants. Application implementation, automated testing and runtime verification have not yet been performed.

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
