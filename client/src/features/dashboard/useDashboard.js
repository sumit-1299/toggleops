import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import { useCurrentUser } from '../auth/useAuth.js';
import { clearSessionState } from '../auth/authUtils.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import { getProjectDashboardRequest } from './dashboardApi.js';
import { dashboardKeys } from './dashboardKeys.js';
import { environmentSchema } from './dashboardSchemas.js';

const DASHBOARD_STALE_TIME_MS = 15 * 1000;

export function useProjectDashboard(projectId, environment) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const isIdValid = isValidProjectId(projectId);
  const isEnvValid = environmentSchema.safeParse(environment).success;

  return useQuery({
    queryKey: dashboardKeys.detail(userId, projectId, environment),
    queryFn: async ({ signal }) => {
      try {
        return await getProjectDashboardRequest(projectId, environment, { signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          clearSessionState(queryClient);
        }
        throw error;
      }
    },
    enabled: Boolean(userId) && isIdValid && isEnvValid,
    staleTime: DASHBOARD_STALE_TIME_MS,
  });
}
