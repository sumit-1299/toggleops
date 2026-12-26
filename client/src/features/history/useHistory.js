import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import { authKeys } from '../auth/authKeys.js';
import { useCurrentUser } from '../auth/useAuth.js';
import { clearSessionState } from '../auth/authUtils.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import { getProjectHistoryRequest } from './historyApi.js';
import { historyKeys } from './historyKeys.js';
import { DEFAULT_HISTORY_LIMIT, DEFAULT_HISTORY_PAGE } from './historySchemas.js';

const HISTORY_STALE_TIME_MS = 15 * 1000;

export function handleHistoryUnauthorized(error, queryClient, expectedUserId) {
  if (error instanceof ApiError && error.status === 401) {
    if (!expectedUserId) return;
    if (queryClient.getQueryData(authKeys.me())?.id !== expectedUserId) return;
    clearSessionState(queryClient);
  }
}

export function useProjectHistory(
  projectId,
  { page = DEFAULT_HISTORY_PAGE, limit = DEFAULT_HISTORY_LIMIT } = {},
) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const isIdValid = isValidProjectId(projectId);

  return useQuery({
    queryKey: historyKeys.list(userId, projectId, { page, limit }),
    queryFn: async ({ signal }) => {
      try {
        return await getProjectHistoryRequest(projectId, { page, limit }, { signal });
      } catch (error) {
        handleHistoryUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    enabled: Boolean(userId) && isIdValid,
    staleTime: HISTORY_STALE_TIME_MS,
  });
}
