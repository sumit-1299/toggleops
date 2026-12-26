import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import { useCurrentUser } from '../auth/useAuth.js';
import { clearSessionState } from '../auth/authUtils.js';
import {
  createProjectRequest,
  getProjectByIdRequest,
  listProjectsRequest,
  updateProjectRequest,
} from './projectApi.js';
import { projectKeys } from './projectKeys.js';
import { dashboardKeys } from '../dashboard/dashboardKeys.js';
import { isValidProjectId } from './projectSchemas.js';

const PROJECTS_STALE_TIME_MS = 30 * 1000;

function handleUnauthorized(error, queryClient) {
  if (error instanceof ApiError && error.status === 401) {
    clearSessionState(queryClient);
  }
}

export function useProjects() {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: projectKeys.list(userId),
    queryFn: async ({ signal }) => {
      try {
        return await listProjectsRequest({ signal });
      } catch (error) {
        handleUnauthorized(error, queryClient);
        throw error;
      }
    },
    enabled: Boolean(userId),
    staleTime: PROJECTS_STALE_TIME_MS,
  });
}

export function useProject(projectId) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const isIdValid = isValidProjectId(projectId);

  const query = useQuery({
    queryKey: projectKeys.detail(userId, projectId),
    queryFn: async ({ signal }) => {
      try {
        return await getProjectByIdRequest(projectId, { signal });
      } catch (error) {
        handleUnauthorized(error, queryClient);
        throw error;
      }
    },
    enabled: Boolean(userId) && isIdValid,
    staleTime: PROJECTS_STALE_TIME_MS,
  });

  return {
    ...query,
    isInvalidId: Boolean(projectId) && !isIdValid,
  };
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ name, description }) => {
      try {
        return await createProjectRequest({ name, description });
      } catch (error) {
        handleUnauthorized(error, queryClient);
        throw error;
      }
    },
    retry: false,
    onSuccess: (project) => {
      if (!userId) return;
      queryClient.setQueryData(projectKeys.detail(userId, project.id), project);
      queryClient.invalidateQueries({ queryKey: projectKeys.list(userId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.user(userId) });
    },
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ projectId, updates }) => {
      try {
        return await updateProjectRequest(projectId, updates);
      } catch (error) {
        handleUnauthorized(error, queryClient);
        throw error;
      }
    },
    retry: false,
    onSuccess: (project) => {
      if (!userId) return;
      queryClient.setQueryData(projectKeys.detail(userId, project.id), project);
      queryClient.invalidateQueries({ queryKey: projectKeys.list(userId) });
    },
  });
}
