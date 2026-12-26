import { ApiError, apiClient } from '../../lib/apiClient.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import { dashboardResponseSchema, environmentSchema } from './dashboardSchemas.js';

const INVALID_DASHBOARD_RESPONSE_MESSAGE =
  'Received an invalid dashboard response from the server.';

function createInvalidDashboardResponseError() {
  return new ApiError(INVALID_DASHBOARD_RESPONSE_MESSAGE, {
    status: null,
    code: 'INVALID_RESPONSE',
  });
}

export function parseDashboardResponse(response, expectedEnvironment) {
  const result = dashboardResponseSchema.safeParse(response);
  if (!result.success) {
    throw createInvalidDashboardResponseError();
  }

  const dashboard = result.data.data;
  if (expectedEnvironment && dashboard.environment !== expectedEnvironment) {
    throw createInvalidDashboardResponseError();
  }

  return dashboard;
}

export async function getProjectDashboardRequest(projectId, environment, options = {}) {
  if (!isValidProjectId(projectId)) {
    throw new ApiError('Invalid project ID format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const envResult = environmentSchema.safeParse(environment);
  if (!envResult.success) {
    throw new ApiError('Invalid environment specified', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const response = await apiClient.get(`/projects/${projectId}/dashboard`, {
    ...options,
    query: { environment: envResult.data },
  });

  return parseDashboardResponse(response, envResult.data);
}
