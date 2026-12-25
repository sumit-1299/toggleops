# ToggleOps data model

Phase 3 design • MongoDB and Mongoose

## Collections

Each document has an ObjectId primary key. References below are ObjectIds. Timestamps use BSON dates.

| Collection | Main fields | Indexes |
| --- | --- | --- |
| users | name, normalized email, passwordHash, createdAt | unique email |
| projects | ownerId, name, normalizedName, description, createdAt, updatedAt | unique (ownerId, normalizedName) |
| settings | projectId, key, kind, type, description, values, updatedAt | unique (projectId, key) |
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
- Flags are boolean and start off everywhere. Configuration values must match their declared string, finite number or boolean type across all three environments. Validate before casting.
- Keys match `^[a-z][a-z0-9_]{0,63}$`. Key, kind and type are fixed after creation.
- The unique index covers both kinds. SkillSwap and AI Career Navigator may each define dark_mode. A second SkillSwap setting with that key returns 409, even under a different kind.
- History grows over time, so store events separately. Preserve the key and before/after snapshots after deletion, recording the previous setting snapshot in `before` and null in `after`. Do not store secrets.

## Atomic changes

Use a transaction-capable MongoDB replica set or sharded cluster. Run the setting read, mutation (including hard deletion) and audit insert in the same session and transaction. Abort the entire transaction if either operation fails; the old value is preserved and no change is applied. Derive the actor from the authenticated session, generate timestamps on the server, and reject client-supplied ownership and timestamp fields.

## Checks before release

1. Verify the compound unique indexes on `projects` `(ownerId, normalizedName)` and `settings` `(projectId, key)` exist. Concurrent duplicate creates (including same-owner project names differing only by case or surrounding whitespace) must yield one saved document, while different owners can create projects with identical names.
2. Change staging and read all three fields back. Only staging should differ.
3. Simulate an audit insert failure in a test database. Check that the setting and event count remain unchanged.
4. Delete a setting with confirmation. Check that the setting document is removed, the audit event retains the previous snapshot in `before` and `null` in `after`, and history remains readable only to the project owner.
