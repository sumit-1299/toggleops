# ToggleOps data model

Phase 3 design • MongoDB and Mongoose

## Collections

Each document has an ObjectId primary key. References below are ObjectIds. Timestamps use BSON dates.

| Collection | Main fields | Indexes |
| --- | --- | --- |
| users | name, normalized email, passwordHash, createdAt | unique email |
| projects | ownerId, name, normalizedName, description, createdAt, updatedAt | unique (ownerId, normalizedName) |
| settings | projectId, key, kind, type, description, values, createdAt, updatedAt | unique (projectId, key) |
| auditlogs | projectId, actorId, key, action, environments, before, after, createdAt | (projectId, createdAt descending) |

## Reference owners and embed fixed values

A project references its owner. Changing an email updates one user document. Project queries must check ownership explicitly. Password hashes stay in users and never appear in API responses.

One setting belongs to one project. The example uses a readable placeholder for the project ID.

```json
{
  "projectId": "skillswap-id",
  "key": "dark_mode",
  "kind": "feature_flag",
  "type": "boolean",
  "values": {
    "development": true,
    "staging": false,
    "production": false
  }
}
```

The console compares three fixed environments together. Embedding keeps the description and type in one place. For a staging change, use a targeted update such as `{ $set: { "values.staging": true } }` after validation. Replacing the entire values object could overwrite another environment’s update. Revisit this choice if customers need many custom environments or separate access policies.

## Invariants

- Normalize user email addresses with `trim().toLowerCase()` before persistence and authentication lookup.
- Preserve the original project `name` for display. Generate `normalizedName` on the server using `trim().toLowerCase()` on create and rename, and enforce the compound unique index on `(ownerId, normalizedName)`. Duplicate project names for the same owner return 409, while different owners may use identical project names.
- **Kinds and types:** `kind` is `"feature_flag"` or `"configuration"`. `type` is `"boolean"`, `"string"` or `"number"` (finite numbers only). Feature flags always use `type: "boolean"` and initialize to `false` across `development`, `staging` and `production`. Configuration values require explicit initial values matching their declared JSON type across all three environments (`false`, `0` and `""` are preserved). Setting values use `Schema.Types.Mixed` with custom validation in `pre('validate')` and service-level checks to prevent implicit Mongoose casting.
- **Keys and immutability:** Keys match `^[a-z][a-z0-9_]{0,63}$`. `projectId`, `key`, `kind` and `type` are marked `immutable: true` and rejected on update requests.
- **Timestamps:** `settings` uses server-generated `createdAt` and `updatedAt`; `auditlogs` uses server-generated `createdAt` only (`updatedAt: false`), with all audit fields marked `immutable: true`.
- The unique index covers both kinds. SkillSwap and AI Career Navigator may each define `dark_mode`. A second SkillSwap setting with that key returns 409, even under a different kind.
- **Audit snapshots and retention:** History grows over time and is stored separately in `auditlogs`. Actions are `"created"`, `"updated"` and `"deleted"`. Each snapshot stores an independent plain object `{ key, kind, type, description, values }`. Creation records `before: null` and `after: snapshot` with all three environments; value updates record `environments: [environment]`; description-only updates record `environments: []`; hard deletion removes the setting document and retains `before: snapshot` and `after: null` with all three environments. `confirmProduction` is never stored in either collection, and no audit update or delete operations exist. Do not store secrets.

## Atomic changes

Use a transaction-capable MongoDB replica set or sharded cluster. `runInTransaction` starts a Mongoose session, runs `session.withTransaction(...)` (delegating eligible transient-error retries to the MongoDB driver), resets the callback result before each attempt, maps duplicate-key errors (`code === 11000`) to HTTP `409` (`SETTING_KEY_ALREADY_EXISTS`), and always awaits `session.endSession()` in `finally`. No non-transactional fallback exists.

Run project ownership verification, setting read, targeted mutation (or hard deletion) and audit insert sequentially on the same transaction session. Abort the entire transaction if either operation fails; the old value and `updatedAt` are preserved and no change is applied. Unchanged value or description writes skip both the update and audit insert so `updatedAt` stays unchanged and no audit event is created. Derive the actor from the authenticated session, generate timestamps on the server, and reject client-supplied ownership and timestamp fields.

## Checks before release

1. Verify the compound unique indexes on `projects` `(ownerId, normalizedName)` and `settings` `(projectId, key)` exist. Concurrent duplicate creates (including same-owner project names differing only by case or surrounding whitespace) must yield one saved document, while different owners can create projects with identical names.
2. Change staging and read all three fields back. Only staging should differ.
3. Simulate an audit insert failure in a test database. Check that the setting and event count remain unchanged.
4. Delete a setting with confirmation. Check that the setting document is removed, the audit event retains the previous snapshot in `before` and `null` in `after`, and history remains readable only to the project owner.
