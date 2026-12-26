/**
 * Manual live integration verification script for ToggleOps settings APIs.
 *
 * Usage (from server/ with the API already running on http://localhost:5000):
 *   node scripts/verify-settings-live.js
 *
 * Side effects:
 * - Creates two temporary test user accounts, two temporary projects and two
 *   temporary feature flag settings via HTTP API calls only.
 * - Deletes only the temporary settings created during this run using their
 *   respective authenticated owners.
 * - Leaves the generated test users, projects and retained audit log records
 *   in the development database for manual MongoDB Atlas inspection.
 *
 * Limitations:
 * - HTTP-level checks cannot count audit events directly (no history endpoint yet).
 * - HTTP-level checks cannot prove real MongoDB transaction rollback under an
 *   audit insertion failure.
 */

import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

const BASE_URL = 'http://localhost:5000';
const AUTH_COOKIE_NAME = 'toggleops_auth';
const REQUEST_TIMEOUT_MS = 10000;

const runId = randomUUID().replaceAll('-', '').slice(0, 12).toLowerCase();
const flagKey = `live_flag_${runId}`;

const results = [];
const cleanupFailures = [];
const createdContext = {
  userA: null,
  userB: null,
  projectAId: null,
  projectBId: null,
  flagACreated: false,
  flagADeleted: false,
  flagBCreated: false,
  flagBDeleted: false,
};

function generateTemporaryPassword() {
  // Cryptographically random 24-byte base64url string (32 ASCII chars, well within 12–72 bytes).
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
  const email = `toggleops-live-${label}-${runId}@example.com`;
  const name = `Live Check ${label.toUpperCase()} ${runId}`;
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

  return { label, email, name, cookie };
}

async function createIsolatedProject(user) {
  const res = await apiRequest('/api/v1/projects', {
    method: 'POST',
    cookie: user.cookie,
    body: {
      name: `ToggleOps Live Verify ${user.label.toUpperCase()} ${runId}`,
      description: 'Temporary isolated project created by verify-settings-live.js',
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

async function cleanupTemporarySettings() {
  if (createdContext.flagACreated && !createdContext.flagADeleted) {
    try {
      const res = await apiRequest(
        `/api/v1/projects/${createdContext.projectAId}/settings/${flagKey}`,
        {
          method: 'DELETE',
          cookie: createdContext.userA.cookie,
          body: { confirmProduction: true },
        },
      );
      if (res.status === 200) {
        createdContext.flagADeleted = true;
      } else if (res.status !== 404) {
        cleanupFailures.push(`User A flag cleanup returned HTTP ${res.status}`);
      }
    } catch (error) {
      cleanupFailures.push(
        `User A flag cleanup failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  if (createdContext.flagBCreated && !createdContext.flagBDeleted) {
    try {
      const res = await apiRequest(
        `/api/v1/projects/${createdContext.projectBId}/settings/${flagKey}`,
        {
          method: 'DELETE',
          cookie: createdContext.userB.cookie,
          body: { confirmProduction: true },
        },
      );
      if (res.status === 200) {
        createdContext.flagBDeleted = true;
      } else if (res.status !== 404) {
        cleanupFailures.push(`User B flag cleanup returned HTTP ${res.status}`);
      }
    } catch (error) {
      cleanupFailures.push(
        `User B flag cleanup failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }
}

function printSummary() {
  const passed = results.filter((item) => item.passed).length;
  const failed = results.length - passed;

  console.log('\n--- Live Integration Verification Summary ---');
  console.log(`Total checks: ${results.length}`);
  console.log(`Passed checks: ${passed}`);
  console.log(`Failed checks: ${failed}`);
  console.log(`Generated project A ID: ${createdContext.projectAId ?? 'none'}`);
  console.log(`Generated project B ID: ${createdContext.projectBId ?? 'none'}`);
  console.log(`Generated setting key: ${flagKey}`);
  console.log('\nExpected audit events for manual MongoDB Atlas inspection:');
  console.log(
    `- Project A (${createdContext.projectAId ?? 'n/a'}): 5 events -> created, updated [development], updated [staging], updated [production], deleted (no event for no-op staging update)`,
  );
  console.log(
    `- Project B (${createdContext.projectBId ?? 'n/a'}): 2 events -> created, deleted (during cleanup)`,
  );
  console.log('\nIntentionally retained records in development database:');
  console.log(
    `- Users: ${[createdContext.userA?.email, createdContext.userB?.email].filter(Boolean).join(', ') || 'none'}`,
  );
  console.log(
    `- Projects: ${[createdContext.projectAId, createdContext.projectBId].filter(Boolean).join(', ') || 'none'}`,
  );
  console.log('- Audit log entries for the temporary settings above');

  if (cleanupFailures.length > 0) {
    console.log('\nCleanup failures:');
    for (const failure of cleanupFailures) {
      console.log(`- ${failure}`);
    }
  } else {
    console.log('\nCleanup failures: none');
  }

  console.log(
    '\nNote: HTTP checks do not verify audit counts (no history endpoint yet) or real transaction rollback on simulated audit insert failure.',
  );

  return failed === 0 && cleanupFailures.length === 0;
}

async function main() {
  let allSucceeded;

  try {
    console.log(`Starting live settings verification against ${BASE_URL}`);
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

    const projectAPath = `/api/v1/projects/${createdContext.projectAId}/settings`;
    const projectBPath = `/api/v1/projects/${createdContext.projectBId}/settings`;
    const flagAPath = `${projectAPath}/${flagKey}`;
    const flagBPath = `${projectBPath}/${flagKey}`;

    const concurrentCreateOk = await runCheck(
      'Concurrent duplicate feature flag creation',
      async () => {
        const payload = {
          key: flagKey,
          kind: 'feature_flag',
          description: 'Temporary live verification flag',
          confirmProduction: true,
        };

        const [res1, res2] = await Promise.all([
          apiRequest(projectAPath, {
            method: 'POST',
            cookie: createdContext.userA.cookie,
            body: payload,
          }),
          apiRequest(projectAPath, {
            method: 'POST',
            cookie: createdContext.userA.cookie,
            body: payload,
          }),
        ]);

        const statuses = [res1.status, res2.status].sort((a, b) => a - b);
        assert.deepEqual(
          statuses,
          [201, 409],
          `Expected [201, 409], got [${statuses.join(', ')}]`,
        );

        createdContext.flagACreated = true;

        const conflictRes = res1.status === 409 ? res1 : res2;
        assert.equal(conflictRes.json?.error?.code, 'SETTING_KEY_ALREADY_EXISTS');

        const listRes = await apiRequest(projectAPath, {
          cookie: createdContext.userA.cookie,
        });
        assert.equal(listRes.status, 200);
        const matches = (listRes.json?.data?.settings ?? []).filter(
          (item) => item.key === flagKey,
        );
        assert.equal(matches.length, 1, `Expected 1 setting, found ${matches.length}`);
      },
    );

    if (!concurrentCreateOk) {
      return;
    }

    await runCheck(
      'Concurrent environment updates (development and staging)',
      async () => {
        const [devRes, stagingRes] = await Promise.all([
          apiRequest(`${flagAPath}/value`, {
            method: 'PATCH',
            cookie: createdContext.userA.cookie,
            body: { environment: 'development', value: true },
          }),
          apiRequest(`${flagAPath}/value`, {
            method: 'PATCH',
            cookie: createdContext.userA.cookie,
            body: { environment: 'staging', value: true },
          }),
        ]);

        assert.equal(devRes.status, 200, `Dev update returned ${devRes.status}`);
        assert.equal(
          stagingRes.status,
          200,
          `Staging update returned ${stagingRes.status}`,
        );

        const getRes = await apiRequest(flagAPath, {
          cookie: createdContext.userA.cookie,
        });
        assert.equal(getRes.status, 200);
        assert.deepEqual(getRes.json?.data?.setting?.values, {
          development: true,
          staging: true,
          production: false,
        });
      },
    );

    await runCheck('No-op staging update preserves value and updatedAt', async () => {
      const beforeRes = await apiRequest(flagAPath, {
        cookie: createdContext.userA.cookie,
      });
      assert.equal(beforeRes.status, 200);
      const beforeSetting = beforeRes.json?.data?.setting;
      assert.equal(beforeSetting?.values?.staging, true);
      const beforeUpdatedAt = beforeSetting?.updatedAt;

      const noopRes = await apiRequest(`${flagAPath}/value`, {
        method: 'PATCH',
        cookie: createdContext.userA.cookie,
        body: { environment: 'staging', value: true },
      });
      assert.equal(noopRes.status, 200);

      const afterRes = await apiRequest(flagAPath, {
        cookie: createdContext.userA.cookie,
      });
      assert.equal(afterRes.status, 200);
      const afterSetting = afterRes.json?.data?.setting;
      assert.equal(afterSetting?.values?.staging, true);
      assert.equal(afterSetting?.updatedAt, beforeUpdatedAt);
    });

    await runCheck('Production confirmation enforcement on updates', async () => {
      for (const [label, body] of [
        ['missing confirmation', { environment: 'production', value: true }],
        [
          'string "true" confirmation',
          { environment: 'production', value: true, confirmProduction: 'true' },
        ],
        [
          'boolean false confirmation',
          { environment: 'production', value: true, confirmProduction: false },
        ],
      ]) {
        const rejectedRes = await apiRequest(`${flagAPath}/value`, {
          method: 'PATCH',
          cookie: createdContext.userA.cookie,
          body,
        });
        assert.equal(
          rejectedRes.status,
          400,
          `Expected 400 for ${label}, got ${rejectedRes.status}`,
        );

        const checkRes = await apiRequest(flagAPath, {
          cookie: createdContext.userA.cookie,
        });
        assert.equal(checkRes.status, 200);
        assert.equal(
          checkRes.json?.data?.setting?.values?.production,
          false,
          `Production value changed after ${label}`,
        );
      }

      const okRes = await apiRequest(`${flagAPath}/value`, {
        method: 'PATCH',
        cookie: createdContext.userA.cookie,
        body: { environment: 'production', value: true, confirmProduction: true },
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.json?.data?.setting?.values?.production, true);
    });

    await runCheck(
      'Cross-user ownership isolation and independent key reuse',
      async () => {
        const readRes = await apiRequest(flagAPath, {
          cookie: createdContext.userB.cookie,
        });
        assert.equal(readRes.status, 404);

        const updateRes = await apiRequest(`${flagAPath}/value`, {
          method: 'PATCH',
          cookie: createdContext.userB.cookie,
          body: { environment: 'staging', value: false },
        });
        assert.equal(updateRes.status, 404);

        const deleteRes = await apiRequest(flagAPath, {
          method: 'DELETE',
          cookie: createdContext.userB.cookie,
          body: { confirmProduction: true },
        });
        assert.equal(deleteRes.status, 404);

        const listRes = await apiRequest(projectAPath, {
          cookie: createdContext.userB.cookie,
        });
        assert.equal(listRes.status, 404);

        const createBRes = await apiRequest(projectBPath, {
          method: 'POST',
          cookie: createdContext.userB.cookie,
          body: {
            key: flagKey,
            kind: 'feature_flag',
            description: 'Independent User B flag with identical key',
            confirmProduction: true,
          },
        });
        assert.equal(createBRes.status, 201);
        createdContext.flagBCreated = true;
      },
    );

    await runCheck(
      'Hard deletion safeguards and User B setting preservation',
      async () => {
        const rejectedDelete = await apiRequest(flagAPath, {
          method: 'DELETE',
          cookie: createdContext.userA.cookie,
          body: {},
        });
        assert.equal(rejectedDelete.status, 400);

        const stillExists = await apiRequest(flagAPath, {
          cookie: createdContext.userA.cookie,
        });
        assert.equal(stillExists.status, 200);

        const deletedRes = await apiRequest(flagAPath, {
          method: 'DELETE',
          cookie: createdContext.userA.cookie,
          body: { confirmProduction: true },
        });
        assert.equal(deletedRes.status, 200);
        createdContext.flagADeleted = true;

        const afterDelete = await apiRequest(flagAPath, {
          cookie: createdContext.userA.cookie,
        });
        assert.equal(afterDelete.status, 404);

        const userBStillExists = await apiRequest(flagBPath, {
          cookie: createdContext.userB.cookie,
        });
        assert.equal(userBStillExists.status, 200);
        assert.deepEqual(userBStillExists.json?.data?.setting?.values, {
          development: false,
          staging: false,
          production: false,
        });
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
    'Fatal error in verify-settings-live.js:',
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exitCode = 1;
});
