import { ApiError, apiClient } from '../../lib/apiClient.js';
import {
  isValidProjectId,
  projectResponseSchema,
  projectsListResponseSchema,
} from './projectSchemas.js';

const INVALID_PROJECT_RESPONSE_MESSAGE =
  'Received an invalid project response from the server.';

function createInvalidProjectResponseError() {
  return new ApiError(INVALID_PROJECT_RESPONSE_MESSAGE, {
    status: null,
    code: 'INVALID_RESPONSE',
  });
}

export function parseProjectsListResponse(response) {
  const result = projectsListResponseSchema.safeParse(response);
  if (!result.success) {
    throw createInvalidProjectResponseError();
  }
  return result.data.data.projects;
}

export function parseProjectResponse(response) {
  const result = projectResponseSchema.safeParse(response);
  if (!result.success) {
    throw createInvalidProjectResponseError();
  }
  return result.data.data.project;
}

function assertValidProjectId(projectId) {
  if (!isValidProjectId(projectId)) {
    throw new ApiError('Invalid project ID format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
}

export async function listProjectsRequest(options = {}) {
  const response = await apiClient.get('/projects', options);
  return parseProjectsListResponse(response);
}

export async function createProjectRequest({ name, description }, options = {}) {
  const payload =
    description !== undefined && description !== '' ? { name, description } : { name };

  const response = await apiClient.post('/projects', payload, options);
  return parseProjectResponse(response);
}

export async function getProjectByIdRequest(projectId, options = {}) {
  assertValidProjectId(projectId);
  const response = await apiClient.get(`/projects/${projectId}`, options);
  return parseProjectResponse(response);
}

export async function updateProjectRequest(projectId, updates, options = {}) {
  assertValidProjectId(projectId);
  const payload = {};
  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.description !== undefined) payload.description = updates.description;

  const response = await apiClient.patch(`/projects/${projectId}`, payload, options);
  return parseProjectResponse(response);
}
