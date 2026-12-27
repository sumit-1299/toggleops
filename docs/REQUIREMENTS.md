# ToggleOps | Feature flags and configuration

Full-stack MVP · R01–R09 implemented (see [TESTING.md](TESTING.md) for verification layers)

## Problem and objective

A developer wants to try a feature in staging without affecting production users. Hard-coded settings require another deployment to change behaviour. ToggleOps lets the project owner edit non-sensitive settings independently in three environments and see the result in a running demo. The consumer must already contain the code for each supported behaviour.

## User stories and acceptance criteria

Each ID identifies a planned check. These are expected outcomes, not test results.

| ID | User goal | Observable acceptance criteria |
| --- | --- | --- |
| R01 | As a developer, I want a private workspace. | Register, sign in, reload and sign out. After logout the UI clears project data. A request without valid authentication returns 401. |
| R02 | As an owner, I want to manage multiple projects. | Create, list and rename projects. Each has development, staging and production. A second account cannot read or change the first account’s project, settings or history even with its ID. Return 404 for inaccessible projects. |
| R03 | As an owner, I want to test features safely. | Create a flag with all values off. Edit its description. Enable it in staging and reload. Development and production remain off. Search by key and filter by state in the selected environment. |
| R04 | As an owner, I want predictable configuration types. | Create a string, finite number or boolean setting with an explicit initial value per environment. Editing one environment preserves the other two. Reject the string "false" for a boolean with 400. Preserve the previous value. |
| R05 | As an owner, I want to avoid accidental releases. | Before any production change, show project, environment, key and proposed change. Cancel sends no write. Production-affecting operations—including initial creation of feature flags or configuration settings (which introduce a `production` key), `production` value updates and deletion across environments—require an explicit `confirmProduction: true` boolean in the API request; the server enforces this and rejects the request otherwise. Description-only updates and `development`/`staging` value updates do not require `confirmProduction`. Ownership checks remain mandatory. Deleting a key removes it across all environments and warns about that scope. |
| R06 | As an owner, I want to trace changes. | Show newest first. Each committed flag or configuration change records actor, project, affected environments, key, before and after values and server time. Keep history after key deletion. Failed, cancelled and unchanged writes create no change event. |
| R07 | As an owner, I want a quick overview. | Show owned project count, enabled and disabled flag counts for the selected project and environment, and recent changes. Counts match the filtered lists after a save. |
| R08 | As a demo user, I want to see changes without reloading. | A second React view uses the signed-in owner’s session and a read-only endpoint scoped to one project and environment. Return only flags and settings. Apply dark_mode, maintenance_mode and welcome_message on the next successful refresh. |
| R09 | As a demo user, I want continuity during an outage. | Follow the recovery checks below. Display Live, Cached or Defaults and the last successful refresh time when available. Maximum cache age warnings are a future enhancement. |

## Business rules and failure handling

- Keys match `^[a-z][a-z0-9_]{0,63}$`. A key is unique across flags and settings within a project. Enforce uniqueness in MongoDB. Duplicate creation returns 409. A different project can reuse the key.
- Keys and types are fixed after creation. Flags control feature availability. Settings supply values. Keep passwords and credentials outside ToggleOps.
- Validate on the server even if React already checked the form. Derive the actor from the authenticated session. Reject unknown environments and use strict Zod validation to reject unexpected request fields with HTTP 400. Show actionable errors without stack traces. Require `confirmProduction: true` for any API request affecting production, including deletion across environments; ownership checks are always mandatory.
- All timestamps are server-generated; reject client-supplied ownership and timestamp fields.
- Setting mutations and audit events must execute within the same MongoDB transaction. Abort the entire transaction if either operation fails; the old value is preserved and no change is applied.
- Use hard deletion for settings while retaining audit history. Record the previous setting snapshot in the audit event's `before` and null in `after`.
- Email addresses are normalized using trim and lowercase before persistence and authentication lookup.
- Preserve the original project name for display, and generate `normalizedName` on the server using `trim().toLowerCase()` on create and rename. Enforce uniqueness with a compound unique index on `(ownerId, normalizedName)` so duplicate names for the same owner return 409, while different owners may use identical project names.
- Disable repeat submission while saving and display success only after confirmation.
- Show the active project and environment beside the controls. Label switches with text and state, support keyboard use, and provide loading, empty, error and retry states.

## Consumer recovery checks

Fetch immediately, then poll every 10 seconds with a 5-second timeout. Keep only validated snapshots in memory, scoped by user, project and environment. Ignore late responses from a previous selection.

| Simulated condition | Expected result |
| --- | --- |
| First request fails | Use light theme, maintenance off and “Welcome”. Show Defaults. |
| API times out, returns 500 or sends malformed data after a valid response | Keep the entire previous snapshot. Show Cached. Continue polling. |
| Switch to an uncached environment during an outage | Use defaults for that environment. Never display the previous environment’s values. |
| Valid response arrives after failure | Replace the snapshot, apply changes and show Live without a reload. A deleted key returns to its default. |
| Logout or access denied | Clear affected data and stop displaying protected content. Do not treat access denial as an outage. |

In-memory data disappears on reload. Cached values can remain stale throughout an outage. The demo is unsuitable for enforcing permissions or emergency shutdowns.

## Delivery order and scope

1. Build one complete path through React, Express, Node and MongoDB. Sign in, create a project, toggle dark_mode in staging, verify persistence and show the change in the demo with an audit entry.
2. Add typed settings, production confirmation, deletion, search, dashboard and recovery behaviour. Test each as it lands.
3. Rehearse the demo from a fresh checkout. Leave team roles, percentage rollouts, WebSockets, replica infrastructure and cloud hosting for later.

## Definition of done

- [x] Map R01–R09 to automated checks or reproducible manual steps. Record actual outcomes, including failures and limitations.
- [x] Verify database persistence, ownership isolation, duplicate rejection, production cancellation, audit consistency and recovery after an outage.
- [x] Include concurrent duplicate creation and transaction rollback in the verification plan.
- [x] Run lint, tests and the production frontend build. Review the diff for credentials, debug output and unrelated changes.
- [ ] Include an example environment file with placeholders. Verify install and run instructions from a clean checkout.
- [x] README covers purpose, features, architecture, stack, setup, commands, screenshots or demo, limitations and 3–5 genuine Code0 activities. For each, describe assistance, independent verification and outcome.
- [ ] Review the public GitHub repository as a signed-out visitor and check every shared link.
