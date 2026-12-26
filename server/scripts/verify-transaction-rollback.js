/**
 * Manual MongoDB transaction rollback verification script for ToggleOps.
 *
 * Usage (from server/ with a transaction-capable replica set / Atlas URI):
 *   MONGODB_TEST_URI="<uri-targeting-toggleops_rollback_test>" node scripts/verify-transaction-rollback.js
 *
 * Safety & isolation:
 * - Reads MONGODB_TEST_URI exclusively; never falls back to MONGODB_URI.
 * - Refuses any URI targeting the main "toggleops" database or any database
 *   other than "toggleops_rollback_test".
 * - Verifies the connected database name before creating collections, indexes
 *   or test records.
 * - Never prints credentials, connection strings or raw connection errors.
 * - Cleans up only records created by this run (never calls dropDatabase).
 *
 * Note:
 * - This script simulates an application-level audit insertion failure inside
 *   the active Mongoose transaction session. It verifies transaction abort and
 *   rollback for that failure mode, which is distinct from a genuine MongoDB
 *   server crash, network partition or storage engine failure.
 */

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';

import Project from '../src/models/Project.js';
import Setting from '../src/models/Setting.js';
import AuditLog from '../src/models/AuditLog.js';
import {
  createFeatureFlag,
  updateSettingValue,
} from '../src/services/setting.service.js';

const EXPECTED_DB_NAME = 'toggleops_rollback_test';
const FORBIDDEN_DB_NAME = 'toggleops';
const SERVER_SELECTION_TIMEOUT_MS = 5000;
const SIMULATED_ERROR_MESSAGE = 'SIMULATED_AUDIT_INSERT_FAILURE';

const runId = randomUUID().replaceAll('-', '').slice(0, 12).toLowerCase();
const flagKey = `rollback_flag_${runId}`;
const actorId = new mongoose.Types.ObjectId().toString();

const results = [];
const cleanupFailures = [];
const context = {
  dbVerified: false,
  projectId: null,
  settingId: null,
  auditCleanupEligible: false,
};

const originalAuditCreate = AuditLog.create.bind(AuditLog);

function extractDatabaseName(uri) {
  if (typeof uri !== 'string') return null;

  const trimmed = uri.trim();
  if (trimmed === '' || /\s/.test(trimmed)) return null;

  const match = /^mongodb(?:\+srv)?:\/\/([^/?#]+)(?:\/([^?#]*))?/i.exec(trimmed);
  if (!match) return null;

  const authority = match[1];
  const atIndex = authority.lastIndexOf('@');
  const hostsPart = atIndex === -1 ? authority : authority.slice(atIndex + 1);
  if (hostsPart.trim() === '') return null;

  const rawDbName = (match[2] ?? '').trim();
  if (rawDbName === '' || rawDbName.includes('/')) return null;

  try {
    return decodeURIComponent(rawDbName);
  } catch {
    return null;
  }
}

function validateTestUri(rawUri) {
  if (typeof rawUri !== 'string' || rawUri.trim() === '') {
    throw new Error(
      'MONGODB_TEST_URI is required (this script never falls back to MONGODB_URI)',
    );
  }

  const dbName = extractDatabaseName(rawUri);
  if (!dbName) {
    throw new Error(
      `MONGODB_TEST_URI must be a valid MongoDB URI explicitly targeting ${EXPECTED_DB_NAME}`,
    );
  }

  if (dbName.toLowerCase() === FORBIDDEN_DB_NAME) {
    throw new Error(`Refusing to run against protected database "${FORBIDDEN_DB_NAME}"`);
  }

  if (dbName !== EXPECTED_DB_NAME) {
    throw new Error(
      `MONGODB_TEST_URI must target "${EXPECTED_DB_NAME}" exactly (refusing other database names)`,
    );
  }

  return rawUri.trim();
}

async function runCheck(name, fn) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected failure';
    results.push({ name, passed: false, message });
    console.log(`FAIL: ${name} — ${message}`);
    return false;
  }
}

async function ensureCollectionsAndIndexes() {
  for (const model of [Project, Setting, AuditLog]) {
    let initFailed = false;

    try {
      await model.createCollection();
    } catch (error) {
      // Ignore NamespaceExists (code 48) when collection already exists.
      if (error?.code !== 48) {
        initFailed = true;
      }
    }

    if (initFailed) {
      throw new Error(`Failed to initialize collection for ${model.modelName}`);
    }
  }

  await Promise.all([Project.init(), Setting.init(), AuditLog.init()]);
}

async function cleanupTestRecords() {
  if (!context.dbVerified || mongoose.connection.readyState !== 1) {
    return;
  }

  if (mongoose.connection.name !== EXPECTED_DB_NAME) {
    cleanupFailures.push('Skipped cleanup because connected database name changed');
    return;
  }

  if (context.auditCleanupEligible && context.projectId) {
    try {
      await AuditLog.deleteMany({ projectId: context.projectId, key: flagKey });
    } catch {
      cleanupFailures.push('Failed to clean up temporary audit log entries');
    }
  }

  if (context.settingId && context.projectId) {
    try {
      await Setting.deleteOne({ _id: context.settingId, projectId: context.projectId });
    } catch {
      cleanupFailures.push('Failed to clean up temporary setting record');
    }
  }

  if (context.projectId) {
    try {
      await Project.deleteOne({ _id: context.projectId, ownerId: actorId });
    } catch {
      cleanupFailures.push('Failed to clean up temporary project record');
    }
  }
}

function printSummary() {
  const passed = results.filter((item) => item.passed).length;
  const failed = results.length - passed;

  console.log('\n--- Transaction Rollback Verification Summary ---');
  console.log(`Run identifier: ${runId}`);
  console.log(`Target database: ${EXPECTED_DB_NAME}`);
  console.log(`Total checks: ${results.length}`);
  console.log(`Passed checks: ${passed}`);
  console.log(`Failed checks: ${failed}`);
  console.log(`Cleanup failures: ${cleanupFailures.length}`);

  if (cleanupFailures.length > 0) {
    for (const failure of cleanupFailures) {
      console.log(`- CLEANUP FAIL: ${failure}`);
    }
  }

  console.log(
    '\nNote: This test simulates an application-level audit insertion failure inside the active transaction; it does not simulate a MongoDB server crash or network partition.',
  );

  return failed === 0 && cleanupFailures.length === 0;
}

async function main() {
  let allSucceeded;
  let initialUpdatedAt;
  let initialAuditCount;
  let inTxMutationVisible = false;
  let failureHookReached = false;

  try {
    console.log('Starting MongoDB transaction rollback verification');
    console.log(`Run identifier: ${runId}\n`);

    const isolated = await runCheck('Database isolation', async () => {
      const testUri = validateTestUri(process.env.MONGODB_TEST_URI);

      try {
        await mongoose.connect(testUri, {
          serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
        });
      } catch {
        throw new Error('Failed to connect to dedicated rollback test database');
      }

      const connectedName = mongoose.connection.name;
      const driverDbName = mongoose.connection.db?.databaseName;
      assert.equal(
        connectedName,
        EXPECTED_DB_NAME,
        `Connected database must be ${EXPECTED_DB_NAME}`,
      );
      assert.equal(
        driverDbName,
        EXPECTED_DB_NAME,
        `Driver database name must be ${EXPECTED_DB_NAME}`,
      );

      context.dbVerified = true;
      await ensureCollectionsAndIndexes();
    });

    if (!isolated) {
      return;
    }

    const project = await Project.create({
      ownerId: actorId,
      name: `ToggleOps Rollback Verify ${runId}`,
      normalizedName: `toggleops rollback verify ${runId}`,
      description: 'Temporary project for transaction rollback verification',
    });
    context.projectId = String(project._id);
    context.auditCleanupEligible = true;

    const createdOk = await runCheck('Initial setting creation', async () => {
      const created = await createFeatureFlag(actorId, context.projectId, {
        key: flagKey,
        description: 'Temporary rollback verification flag',
        confirmProduction: true,
      });

      context.settingId = created.id;
      assert.deepEqual(created.values, {
        development: false,
        staging: false,
        production: false,
      });

      const stored = await Setting.findOne({
        _id: context.settingId,
        projectId: context.projectId,
      }).lean();
      assert.ok(stored, 'Expected created setting to exist in test database');
      initialUpdatedAt = stored.updatedAt;
    });

    if (!createdOk) {
      return;
    }

    const initialAuditOk = await runCheck('Initial audit event', async () => {
      initialAuditCount = await AuditLog.countDocuments({
        projectId: context.projectId,
        key: flagKey,
      });
      assert.equal(initialAuditCount, 1, `Expected 1 initial audit event`);
    });

    if (!initialAuditOk) {
      return;
    }

    const simulatedError = new Error(SIMULATED_ERROR_MESSAGE);
    simulatedError.name = 'SimulatedAuditFailure';
    let caughtError = null;

    AuditLog.create = async (docs, options) => {
      failureHookReached = true;

      if (!options?.session) {
        throw new Error('AuditLog.create did not receive active transaction session');
      }

      const inTxDoc = await Setting.findOne({
        _id: context.settingId,
        projectId: context.projectId,
      })
        .session(options.session)
        .lean();

      inTxMutationVisible = inTxDoc?.values?.staging === true;
      throw simulatedError;
    };

    try {
      await updateSettingValue(actorId, context.projectId, flagKey, {
        environment: 'staging',
        value: true,
      });
    } catch (error) {
      caughtError = error;
    } finally {
      AuditLog.create = originalAuditCreate;
    }

    await runCheck('In-transaction mutation visibility', async () => {
      assert.equal(
        inTxMutationVisible,
        true,
        'Expected staging: true to be visible inside the active transaction before audit failure',
      );
    });

    await runCheck('Controlled audit failure', async () => {
      assert.equal(
        failureHookReached,
        true,
        'Controlled AuditLog.create failure hook was not reached',
      );
      assert.equal(
        caughtError,
        simulatedError,
        'Expected the exact simulated audit failure to abort the transaction',
      );
    });

    const afterAbortDoc = await Setting.findOne({
      _id: context.settingId,
      projectId: context.projectId,
    }).lean();

    await runCheck('Transaction rollback', async () => {
      assert.ok(afterAbortDoc, 'Expected setting to still exist after rollback');
      assert.deepEqual(afterAbortDoc.values, {
        development: false,
        staging: false,
        production: false,
      });
    });

    await runCheck('Timestamp preservation', async () => {
      assert.ok(afterAbortDoc?.updatedAt instanceof Date);
      assert.equal(
        afterAbortDoc.updatedAt.getTime(),
        initialUpdatedAt.getTime(),
        'Expected updatedAt to remain unchanged after transaction rollback',
      );
    });

    await runCheck('Audit count preservation', async () => {
      const countAfterAbort = await AuditLog.countDocuments({
        projectId: context.projectId,
        key: flagKey,
      });
      assert.equal(
        countAfterAbort,
        initialAuditCount,
        'Expected audit event count to remain unchanged after transaction rollback',
      );
    });

    await runCheck('Successful recovery transaction', async () => {
      const recovered = await updateSettingValue(actorId, context.projectId, flagKey, {
        environment: 'staging',
        value: true,
      });

      assert.deepEqual(recovered.values, {
        development: false,
        staging: true,
        production: false,
      });

      const storedAfterRecovery = await Setting.findOne({
        _id: context.settingId,
        projectId: context.projectId,
      }).lean();
      assert.deepEqual(storedAfterRecovery?.values, {
        development: false,
        staging: true,
        production: false,
      });

      const events = await AuditLog.find({
        projectId: context.projectId,
        key: flagKey,
      })
        .sort({ createdAt: 1 })
        .lean();

      assert.equal(events.length, initialAuditCount + 1);
      const updateEvent = events[events.length - 1];
      assert.equal(updateEvent.action, 'updated');
      assert.deepEqual(updateEvent.environments, ['staging']);
      assert.equal(String(updateEvent.actorId), actorId);
      assert.equal(String(updateEvent.projectId), context.projectId);
      assert.equal(updateEvent.before?.values?.staging, false);
      assert.equal(updateEvent.after?.values?.staging, true);
    });
  } finally {
    AuditLog.create = originalAuditCreate;

    await runCheck('Cleanup', async () => {
      await cleanupTestRecords();
      assert.equal(
        cleanupFailures.length,
        0,
        cleanupFailures.join('; ') || 'Cleanup failed',
      );
    });

    if (mongoose.connection.readyState !== 0) {
      try {
        await mongoose.disconnect();
      } catch {
        cleanupFailures.push('Failed to disconnect Mongoose');
      }
    }

    allSucceeded = printSummary();
  }

  process.exitCode = allSucceeded ? 0 : 1;
}

main().catch((error) => {
  AuditLog.create = originalAuditCreate;
  console.error(
    'Fatal error in verify-transaction-rollback.js:',
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exitCode = 1;
});
