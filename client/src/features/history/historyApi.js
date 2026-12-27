import { ApiError, apiClient } from '../../lib/apiClient.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import {
  DEFAULT_HISTORY_LIMIT,
  DEFAULT_HISTORY_PAGE,
  historyResponseSchema,
} from './historySchemas.js';

const INVALID_HISTORY_RESPONSE_MESSAGE =
  'Received an invalid history response from the server.';

function createInvalidHistoryResponseError() {
  return new ApiError(INVALID_HISTORY_RESPONSE_MESSAGE, {
    status: null,
    code: 'INVALID_RESPONSE',
  });
}

export function parseHistoryResponse(response) {
  const result = historyResponseSchema.safeParse(response);
  if (!result.success) {
    throw createInvalidHistoryResponseError();
  }
  return result.data.data;
}

export async function getProjectHistoryRequest(
  projectId,
  { page = DEFAULT_HISTORY_PAGE, limit = DEFAULT_HISTORY_LIMIT } = {},
  options = {},
) {
  if (!isValidProjectId(projectId)) {
    throw new ApiError('Invalid project ID format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  if (!Number.isSafeInteger(page) || page < 1) {
    throw new ApiError('Page must be a positive integer', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError('Limit must be a positive integer between 1 and 100', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  if (!Number.isSafeInteger((page - 1) * limit)) {
    throw new ApiError('Pagination offset exceeds safe integer range', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const response = await apiClient.get(`/projects/${projectId}/history`, {
    ...options,
    query: { page, limit },
  });

  return parseHistoryResponse(response);
}
