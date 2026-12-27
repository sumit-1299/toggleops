# ToggleOps architecture

Full-stack MVP • Implemented architecture and verification

## System boundary

One React client provides a management console and a read-only playground. Both use the signed-in owner’s session. One Node.js process runs Express, with separate modules for authentication, projects, settings, history, dashboard and consumer configuration. All nested project routes share authentication and project ownership verification while preserving the four-collection MongoDB design so settings and history share a database transaction.

```mermaid
flowchart TD
  Console[React console] --> API[Express API]
  Demo[React playground] --> Read[Read-only config route]
  Read --> Access[Authenticate and check ownership]
  API --> Access
  Access --> Service[Project, settings and read services]
  Service --> DB[(MongoDB via Mongoose)]
```

## Walkthrough • Turn on staging dark mode

1. React shows the current project, key and environment. Disable the switch while saving. For production-affecting operations—initial feature flag or configuration creation, `production` value updates, and deletion across environments—show the proposed change and require explicit confirmation via `confirmProduction: true`; the server enforces this while keeping `development`/`staging` value updates and description-only changes independent of production confirmation. Ownership checks are always mandatory.
2. Express authenticates the request. Validate the key, allowed environment and actual JSON type. Reject a string such as "false" for a flag. Use strict Zod validation to reject unexpected request fields with HTTP 400. All timestamps are server-generated; reject client-supplied ownership and timestamp fields.
3. Check the project against the verified user ID. Scope the setting lookup by project and key. Never accept an owner ID as proof of identity.
4. The service reads the old value, updates only the selected field (or hard-deletes the setting) and appends the audit event (recording the previous setting snapshot in `before` and `null` in `after` for deletion) in one transaction. Abort the entire transaction if either operation fails; the old value is preserved and no change is applied. Skip unchanged writes. Return success after commit.
5. React displays the saved value. On failure, retain the previous state and show a retry option. The playground reads only the selected environment on its next refresh.

## Consumer resilience

Fetch immediately and poll every 10 seconds with a 5-second timeout. Avoid overlapping requests. Ignore late results after a project or environment switch. Validate the entire response before replacing the in-memory snapshot.

| Condition | Playground behaviour |
| --- | --- |
| Valid response | Apply the snapshot and display Live with refresh time. |
| Timeout, malformed response or server failure | Use the matching cached snapshot or defaults. Continue polling. |
| No cache | Use light theme, maintenance off and Welcome. |
| Sign-out, denied access or missing project | Clear affected state and stop showing protected data. |

Partition cache by user, project and environment. Clear it on logout. A reload loses the cache. Stale flags cannot enforce access control. Maximum cache age warnings are a future enhancement.

## Verification plan

Use two tabs and two environments. Confirm staging changes appear in the staging playground and leave production unchanged. Cancel a production change and check that no write occurs. Verify concurrent duplicate creation and transaction rollback against the database. Stop the API, observe Cached, restart and verify Live. Test rejected access separately with another account. Record observed results in the test report.
