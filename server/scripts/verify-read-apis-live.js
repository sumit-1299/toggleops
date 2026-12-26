/**
 * Manual live integration verification script for ToggleOps read-only APIs:
 * - GET /api/v1/projects/:projectId/history
 * - GET /api/v1/projects/:projectId/dashboard
 * - GET /api/v1/projects/:projectId/config
 *
 * Usage (from server/ with the API already running on http://localhost:5000):
 *   node scripts/verify-read-apis-live.js
 *
 * Side effects:
 * - Creates two temporary test user accounts, two temporary projects and
 *   temporary settings in Project A via HTTP API calls only.
 * - Deletes only the temporary settings created during this run using their
 *   authenticated owner.
 * - Leaves the generated test users, projects and retained audit log records
 *   in the development database for manual inspection.
 */

import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

const BASE_URL = 'http://localhost:5000';
const AUTH_COOKIE_NAME = 'toggleops_auth';
const REQUEST_TIMEOUT_MS = 10000;

const runId = randomUUID().replaceAll('-', '').slice(0, 12).toLowerCase();
const flagDarkKey = `live_dark_${runId}`;
const flagMaintKey = `live_maint_${runId}`;
const cfgBoolKey = `live_bool_${runId}`;
const cfgNumberKey = `live_num_${runId}`;
const cfgStringKey = `live_str_${runId}`;

const results = [];
const cleanupFailures = [];
const createdContext = {
  userA: null,
  userB: null,
  projectAId: null,
  projectBId: null,
  // Tracks { key, projectId, userLabel, deleted } so cleanup removes only this run's settings.
  settings: [],
};

function generateTemporaryPassword() {
  return randomBytes(24).toString('base64url');
}

function extractAuthCookie(response) {
  const setCookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [];

  for (const header of setCookies) {
    const firstPart = header.split(';')[0]?.trim();
    if (firstPart?.startsWith(`${AUTH_COOKIE_NAME}=`)) {
      const value = firstPart.slice(`${AUTH_COOKIE_NAME}=`.length);
      if (value.length > 0) {
        return firstPart;
      }
    }
  }

  return null;
}

async function apiRequest(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};

  if (cookie) {
    headers.Cookie = cookie;
  }

  let serializedBody;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: serializedBody,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const rawText = await response.text();
  let json = null;

  if (rawText.length > 0) {
    try {
      json = JSON.parse(rawText);
    } catch {
      json = null;
    }
  }

  return {
    status: response.status,
    json,
    rawText,
    response,
  };
}

async function runCheck(name, fn) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected error';
    results.push({ name, passed: false, message });
    console.log(`FAIL: ${name} — ${message}`);
    return false;
  }
}

async function registerAndLogin(label) {
  const email = `toggleops-read-live-${label}-${runId}@example.com`;
  const name = `Read Live ${label.toUpperCase()} ${runId}`;
  const password = generateTemporaryPassword();

  const registerRes = await apiRequest('/api/v1/auth/register', {
    method: 'POST',
    body: { name, email, password },
  });
  assert.equal(
    registerRes.status,
    201,
    `Expected HTTP 201 registering user ${label}, got ${registerRes.status}`,
  );
  assert.equal(registerRes.json?.success, true);

  const loginRes = await apiRequest('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(
    loginRes.status,
    200,
    `Expected HTTP 200 logging in user ${label}, got ${loginRes.status}`,
  );

  const cookie = extractAuthCookie(loginRes.response);
  assert.ok(cookie, `Missing ${AUTH_COOKIE_NAME} cookie in login response for ${label}`);

  return { label, id: loginRes.json?.data?.user?.id, email, name, cookie };
}

async function createIsolatedProject(user) {
  const res = await apiRequest('/api/v1/projects', {
    method: 'POST',
    cookie: user.cookie,
    body: {
      name: `ToggleOps Read Live ${user.label.toUpperCase()} ${runId}`,
      description: 'Temporary isolated project created by verify-read-apis-live.js',
    },
  });
  assert.equal(
    res.status,
    201,
    `Expected HTTP 201 creating project for ${user.label}, got ${res.status}`,
  );
  const projectId = res.json?.data?.project?.id;
  assert.ok(projectId, `Missing project ID in response for ${user.label}`);
  return projectId;
}

async function createTrackedSetting(user, projectId, payload) {
  const res = await apiRequest(`/api/v1/projects/${projectId}/settings`, {
    method: 'POST',
    cookie: user.cookie,
    body: { ...payload, confirmProduction: true },
  });
  assert.equal(
    res.status,
    201,
    `Expected HTTP 201 creating setting ${payload.key}, got ${res.status}`,
  );
  const entry = { key: payload.key, projectId, userLabel: user.label, deleted: false };
  createdContext.settings.push(entry);
  return entry;
}

function assertEventsNewestFirst(events) {
  for (let i = 1; i < events.length; i += 1) {
    const prev = events[i - 1];
    const curr = events[i];
    const prevTime = Date.parse(prev.createdAt);
    const currTime = Date.parse(curr.createdAt);
    assert.ok(
      Number.isFinite(prevTime) && Number.isFinite(currTime),
      'Audit event timestamps must be valid ISO dates',
    );
    if (prevTime === currTime) {
      assert.ok(
        prev.id > curr.id,
        `Expected deterministic descending ID tie-break: ${prev.id} > ${curr.id}`,
      );
    } else {
      assert.ok(
        prevTime > currTime,
        `Expected newest-first ordering: ${prev.createdAt} > ${curr.createdAt}`,
      );
    }
  }
}

async function cleanupTemporarySettings() {
  for (const entry of createdContext.settings) {
    if (entry.deleted) {
      continue;
    }

    const user = entry.userLabel === 'a' ? createdContext.userA : createdContext.userB;
    if (!user?.cookie) {
      cleanupFailures.push(`Missing session to delete setting ${entry.key}`);
      continue;
    }

    try {
      const res = await apiRequest(
        `/api/v1/projects/${entry.projectId}/settings/${entry.key}`,
        {
          method: 'DELETE',
          cookie: user.cookie,
          body: { confirmProduction: true },
        },
      );
      if (res.status === 200 || res.status === 404) {
        entry.deleted = true;
      } else {
        cleanupFailures.push(
          `Cleanup DELETE for ${entry.key} returned HTTP ${res.status}`,
        );
      }
    } catch (error) {
      cleanupFailures.push(
        `Cleanup DELETE for ${entry.key} failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }
}

function printSummary() {
  const passed = results.filter((item) => item.passed).length;
  const failed = results.length - passed;
  const retainedSettings = createdContext.settings
    .filter((entry) => !entry.deleted)
    .map((entry) => entry.key);

  console.log('\n--- Read APIs Live Verification Summary ---');
  console.log(`Total checks: ${results.length}`);
  console.log(`Passed checks: ${passed}`);
  console.log(`Failed checks: ${failed}`);
  console.log(`Generated project A ID: ${createdContext.projectAId ?? 'none'}`);
  console.log(`Generated project B ID: ${createdContext.projectBId ?? 'none'}`);
  console.log(
    `Temporary settings created: ${createdContext.settings.map((s) => s.key).join(', ') || 'none'}`,
  );
  console.log(
    `Settings left uncleaned: ${retainedSettings.length > 0 ? retainedSettings.join(', ') : 'none'}`,
  );
  console.log('\nIntentionally retained records in development database:');
  console.log(
    `- Users: ${[createdContext.userA?.email, createdContext.userB?.email].filter(Boolean).join(', ') || 'none'}`,
  );
  console.log(
    `- Projects: ${[createdContext.projectAId, createdContext.projectBId].filter(Boolean).join(', ') || 'none'}`,
  );
  console.log('- Audit log entries for the temporary settings created in Project A');

  if (cleanupFailures.length > 0) {
    console.log('\nCleanup failures:');
    for (const failure of cleanupFailures) {
      console.log(`- ${failure}`);
    }
  } else {
    console.log('\nCleanup failures: none');
  }

  return failed === 0 && cleanupFailures.length === 0;
}

async function main() {
  let allSucceeded;

  try {
    console.log(`Starting live read API verification against ${BASE_URL}`);
    console.log(`Run identifier: ${runId}\n`);

    const ready = await runCheck(
      'API and MongoDB readiness (/api/v1/ready)',
      async () => {
        const res = await apiRequest('/api/v1/ready');
        assert.equal(res.status, 200, `Expected HTTP 200, got ${res.status}`);
        assert.equal(res.json?.status, 'ready');
        assert.equal(res.json?.database, 'connected');
      },
    );

    if (!ready) {
      return;
    }

    const setupOk = await runCheck(
      'Isolated test account and project setup',
      async () => {
        createdContext.userA = await registerAndLogin('a');
        createdContext.userB = await registerAndLogin('b');
        createdContext.projectAId = await createIsolatedProject(createdContext.userA);
        createdContext.projectBId = await createIsolatedProject(createdContext.userB);
      },
    );

    if (!setupOk) {
      return;
    }

    const projectAId = createdContext.projectAId;
    const projectBId = createdContext.projectBId;
    const userA = createdContext.userA;
    const userB = createdContext.userB;
    const projectAPath = `/api/v1/projects/${projectAId}`;
    const projectBPath = `/api/v1/projects/${projectBId}`;

    let flagMaintEntry;

    await runCheck(
      'Unauthenticated access returns 401 on history, dashboard and config',
      async () => {
        for (const path of [
          `${projectAPath}/history`,
          `${projectAPath}/dashboard?environment=staging`,
          `${projectAPath}/config?environment=staging`,
        ]) {
          const res = await apiRequest(path);
          assert.equal(res.status, 401, `Expected 401 for ${path}, got ${res.status}`);
          assert.equal(res.json?.error?.code, 'UNAUTHORIZED');
        }
      },
    );

    await runCheck(
      'Cross-user access returns 404 on history, dashboard and config',
      async () => {
        for (const path of [
          `${projectAPath}/history`,
          `${projectAPath}/dashboard?environment=staging`,
          `${projectAPath}/config?environment=staging`,
        ]) {
          const res = await apiRequest(path, { cookie: userB.cookie });
          assert.equal(res.status, 404, `Expected 404 for ${path}, got ${res.status}`);
          assert.equal(res.json?.error?.code, 'PROJECT_NOT_FOUND');
        }
      },
    );

    await runCheck(
      'Invalid query parameters return 400 on history, dashboard and config',
      async () => {
        for (const path of [
          `${projectAPath}/history?page=0`,
          `${projectAPath}/history?limit=101`,
          `${projectAPath}/history?page=1&page=2`,
          `${projectAPath}/history?ownerId=${userB.id}`,
          `${projectAPath}/dashboard`,
          `${projectAPath}/dashboard?environment=qa`,
          `${projectAPath}/dashboard?environment=staging&environment=production`,
          `${projectAPath}/dashboard?environment=staging&extra=1`,
          `${projectAPath}/config`,
          `${projectAPath}/config?environment=local`,
          `${projectAPath}/config?environment=staging&environment=development`,
          `${projectAPath}/config?environment=staging&actorId=${userB.id}`,
        ]) {
          const res = await apiRequest(path, { cookie: userA.cookie });
          assert.equal(res.status, 400, `Expected 400 for ${path}, got ${res.status}`);
          assert.equal(res.json?.error?.code, 'VALIDATION_ERROR');
        }
      },
    );

    await runCheck(
      'Empty project returns zero counts, empty recentChanges, empty history and empty config',
      async () => {
        const dashRes = await apiRequest(
          `${projectBPath}/dashboard?environment=staging`,
          { cookie: userB.cookie },
        );
        assert.equal(dashRes.status, 200);
        assert.deepEqual(dashRes.json?.data, {
          environment: 'staging',
          projectCount: 1,
          counts: {
            featureFlags: { total: 0, enabled: 0, disabled: 0 },
            configurations: { total: 0 },
          },
          recentChanges: [],
        });

        const histRes = await apiRequest(`${projectBPath}/history`, {
          cookie: userB.cookie,
        });
        assert.equal(histRes.status, 200);
        assert.deepEqual(histRes.json?.data, {
          events: [],
          pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
        });

        const cfgRes = await apiRequest(`${projectBPath}/config?environment=staging`, {
          cookie: userB.cookie,
        });
        assert.equal(cfgRes.status, 200);
        assert.deepEqual(cfgRes.json?.data, { flags: {}, settings: {} });
      },
    );

    const seedOk = await runCheck(
      'Seed representative flags, typed configurations and environment-specific updates',
      async () => {
        await createTrackedSetting(userA, projectAId, {
          key: flagDarkKey,
          kind: 'feature_flag',
          description: 'Live dark mode flag',
        });
        flagMaintEntry = await createTrackedSetting(userA, projectAId, {
          key: flagMaintKey,
          kind: 'feature_flag',
          description: 'Live maintenance flag',
        });
        await createTrackedSetting(userA, projectAId, {
          key: cfgBoolKey,
          kind: 'configuration',
          type: 'boolean',
          description: 'Boolean configuration excluded from flag counts',
          values: { development: false, staging: true, production: false },
        });
        await createTrackedSetting(userA, projectAId, {
          key: cfgNumberKey,
          kind: 'configuration',
          type: 'number',
          description: 'Numeric configuration',
          values: { development: 0, staging: 10, production: 0 },
        });
        await createTrackedSetting(userA, projectAId, {
          key: cfgStringKey,
          kind: 'configuration',
          type: 'string',
          description: 'String configuration',
          values: { development: '', staging: 'Welcome Tester', production: '' },
        });

        const enableDarkRes = await apiRequest(
          `${projectAPath}/settings/${flagDarkKey}/value`,
          {
            method: 'PATCH',
            cookie: userA.cookie,
            body: { environment: 'staging', value: true },
          },
        );
        assert.equal(enableDarkRes.status, 200);

        const updateNumRes = await apiRequest(
          `${projectAPath}/settings/${cfgNumberKey}/value`,
          {
            method: 'PATCH',
            cookie: userA.cookie,
            body: { environment: 'staging', value: 50 },
          },
        );
        assert.equal(updateNumRes.status, 200);

        // No-op write should not create an extra audit event.
        const noopRes = await apiRequest(
          `${projectAPath}/settings/${flagDarkKey}/value`,
          {
            method: 'PATCH',
            cookie: userA.cookie,
            body: { environment: 'staging', value: true },
          },
        );
        assert.equal(noopRes.status, 200);
      },
    );

    if (!seedOk) {
      return;
    }

    await runCheck(
      'Dashboard counts match actual settings and exclude boolean configurations',
      async () => {
        const stagingRes = await apiRequest(
          `${projectAPath}/dashboard?environment=staging`,
          { cookie: userA.cookie },
        );
        assert.equal(stagingRes.status, 200);
        const stagingData = stagingRes.json?.data;
        assert.equal(stagingData?.environment, 'staging');
        assert.equal(stagingData?.projectCount, 1);
        assert.deepEqual(stagingData?.counts, {
          featureFlags: { total: 2, enabled: 1, disabled: 1 },
          configurations: { total: 3 },
        });
        assert.equal(
          stagingData.counts.featureFlags.enabled +
            stagingData.counts.featureFlags.disabled,
          stagingData.counts.featureFlags.total,
        );
        assert.equal(stagingData?.recentChanges?.length, 5);
        assertEventsNewestFirst(stagingData.recentChanges);

        const prodRes = await apiRequest(
          `${projectAPath}/dashboard?environment=production`,
          { cookie: userA.cookie },
        );
        assert.equal(prodRes.status, 200);
        assert.deepEqual(prodRes.json?.data?.counts, {
          featureFlags: { total: 2, enabled: 0, disabled: 2 },
          configurations: { total: 3 },
        });
      },
    );

    await runCheck(
      'Consumer config enforces environment isolation, preserves types/falsy values, omits metadata and sets no-store headers',
      async () => {
        const stagingRes = await apiRequest(
          `${projectAPath}/config?environment=staging`,
          { cookie: userA.cookie },
        );
        assert.equal(stagingRes.status, 200);
        assert.equal(
          stagingRes.response.headers.get('cache-control'),
          'no-store, no-cache, must-revalidate, private',
        );
        assert.equal(stagingRes.response.headers.get('pragma'), 'no-cache');
        assert.equal(stagingRes.response.headers.get('expires'), '0');
        assert.deepEqual(Object.keys(stagingRes.json?.data ?? {}).sort(), [
          'flags',
          'settings',
        ]);
        assert.deepEqual(stagingRes.json?.data, {
          flags: {
            [flagDarkKey]: true,
            [flagMaintKey]: false,
          },
          settings: {
            [cfgBoolKey]: true,
            [cfgNumberKey]: 50,
            [cfgStringKey]: 'Welcome Tester',
          },
        });

        for (const forbidden of [
          'projectId',
          'ownerId',
          'actorId',
          'createdAt',
          'updatedAt',
          'description',
          userA.email,
        ]) {
          assert.ok(
            !stagingRes.rawText.includes(forbidden),
            `Consumer config must not expose ${forbidden}`,
          );
        }

        const devRes = await apiRequest(
          `${projectAPath}/config?environment=development`,
          { cookie: userA.cookie },
        );
        assert.equal(devRes.status, 200);
        assert.strictEqual(devRes.json?.data?.flags?.[flagDarkKey], false);
        assert.strictEqual(devRes.json?.data?.settings?.[cfgBoolKey], false);
        assert.strictEqual(devRes.json?.data?.settings?.[cfgNumberKey], 0);
        assert.strictEqual(devRes.json?.data?.settings?.[cfgStringKey], '');
      },
    );

    await runCheck(
      'Audit history ordering, pagination, public actor fields and snapshot accuracy',
      async () => {
        // 5 creates + 2 real updates = 7 events (no-op update excluded).
        const page1Res = await apiRequest(`${projectAPath}/history?page=1&limit=3`, {
          cookie: userA.cookie,
        });
        assert.equal(page1Res.status, 200);
        assert.deepEqual(page1Res.json?.data?.pagination, {
          total: 7,
          page: 1,
          limit: 3,
          totalPages: 3,
        });
        assert.equal(page1Res.json?.data?.events?.length, 3);
        assertEventsNewestFirst(page1Res.json.data.events);

        const page2Res = await apiRequest(`${projectAPath}/history?page=2&limit=3`, {
          cookie: userA.cookie,
        });
        assert.equal(page2Res.status, 200);
        assert.equal(page2Res.json?.data?.events?.length, 3);
        assertEventsNewestFirst(page2Res.json.data.events);

        const page3Res = await apiRequest(`${projectAPath}/history?page=3&limit=3`, {
          cookie: userA.cookie,
        });
        assert.equal(page3Res.status, 200);
        assert.equal(page3Res.json?.data?.events?.length, 1);

        const allEvents = [
          ...page1Res.json.data.events,
          ...page2Res.json.data.events,
          ...page3Res.json.data.events,
        ];
        assertEventsNewestFirst(allEvents);
        assert.equal(new Set(allEvents.map((e) => e.id)).size, 7);

        const numUpdate = allEvents.find(
          (e) => e.key === cfgNumberKey && e.action === 'updated',
        );
        assert.ok(numUpdate, 'Missing update audit event for numeric configuration');
        assert.deepEqual(numUpdate.environments, ['staging']);
        assert.strictEqual(numUpdate.before?.values?.staging, 10);
        assert.strictEqual(numUpdate.after?.values?.staging, 50);

        for (const event of allEvents) {
          assert.deepEqual(Object.keys(event.actor ?? {}).sort(), [
            'email',
            'id',
            'name',
          ]);
          assert.equal(event.actor.id, userA.id);
        }
        assert.ok(!page1Res.rawText.includes('passwordHash'));
      },
    );

    await runCheck(
      'Deleted setting is removed from config/dashboard while retaining audit snapshot',
      async () => {
        const delRes = await apiRequest(`${projectAPath}/settings/${flagMaintKey}`, {
          method: 'DELETE',
          cookie: userA.cookie,
          body: { confirmProduction: true },
        });
        assert.equal(delRes.status, 200);
        flagMaintEntry.deleted = true;

        const cfgRes = await apiRequest(`${projectAPath}/config?environment=staging`, {
          cookie: userA.cookie,
        });
        assert.equal(cfgRes.status, 200);
        assert.equal(Object.hasOwn(cfgRes.json?.data?.flags ?? {}, flagMaintKey), false);

        const dashRes = await apiRequest(
          `${projectAPath}/dashboard?environment=staging`,
          { cookie: userA.cookie },
        );
        assert.equal(dashRes.status, 200);
        assert.deepEqual(dashRes.json?.data?.counts?.featureFlags, {
          total: 1,
          enabled: 1,
          disabled: 0,
        });

        const histRes = await apiRequest(`${projectAPath}/history?page=1&limit=20`, {
          cookie: userA.cookie,
        });
        assert.equal(histRes.status, 200);
        assert.equal(histRes.json?.data?.pagination?.total, 8);
        const deleteEvent = histRes.json.data.events.find(
          (e) => e.key === flagMaintKey && e.action === 'deleted',
        );
        assert.ok(deleteEvent, 'Expected retained delete audit event');
        assert.deepEqual(deleteEvent.environments, [
          'development',
          'staging',
          'production',
        ]);
        assert.equal(deleteEvent.before?.key, flagMaintKey);
        assert.strictEqual(deleteEvent.after, null);
      },
    );
  } finally {
    await cleanupTemporarySettings();
    allSucceeded = printSummary();
  }

  process.exitCode = allSucceeded ? 0 : 1;
}

main().catch((error) => {
  console.error(
    'Fatal error in verify-read-apis-live.js:',
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exitCode = 1;
});
