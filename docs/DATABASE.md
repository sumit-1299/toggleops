# ToggleOps data model

Phase 3 design • MongoDB and Mongoose

## Collections

Each document has an ObjectId primary key. References below are ObjectIds. Timestamps use BSON dates.

| Collection | Main fields | Indexes |
| --- | --- | --- |
| users | name, normalized email, passwordHash, createdAt | unique email |
| projects | ownerId, name, description, createdAt | ownerId |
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

- Flags are boolean and start off everywhere. Configuration values must match their declared string, finite number or boolean type across all three environments. Validate before casting.
- Keys match `^[a-z][a-z0-9_]{0,63}$`. Key, kind and type are fixed after creation.
- The unique index covers both kinds. SkillSwap and AI Career Navigator may each define dark_mode. A second SkillSwap setting with that key returns 409, even under a different kind.
- History grows over time, so store events separately. Preserve the key and before/after snapshots after deletion. Do not store secrets.

## Atomic changes

Use a transaction-capable MongoDB replica set or sharded cluster. Run the setting read, mutation and audit insert in the same session and transaction. Abort on failure. Generate the actor from the authenticated identity and the timestamp on the server. A single nested update is atomic within one document, but does not by itself cover the separate audit insert.

## Checks before release

1. Verify the compound index exists. Concurrent duplicate creates must yield one saved document.
2. Change staging and read all three fields back. Only staging should differ.
3. Simulate an audit insert failure in a test database. Check that the setting and event count remain unchanged.
4. Delete a setting with confirmation. Check that history remains readable only to the project owner.
