import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import { useCurrentUser } from '../auth/useAuth.js';
import { authKeys } from '../auth/authKeys.js';
import { clearSessionState } from '../auth/authUtils.js';
import { dashboardKeys } from '../dashboard/dashboardKeys.js';
import { historyKeys } from '../history/historyKeys.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import {
  createConfigurationRequest,
  createFeatureFlagRequest,
  deleteSettingRequest,
  getSettingByKeyRequest,
  listSettingsRequest,
  updateFlagValueRequest,
  updateSettingDescriptionRequest,
  updateSettingValueRequest,
} from './settingApi.js';
import { settingKeys } from './settingKeys.js';
import { isValidSettingKey } from './settingSchemas.js';

const SETTINGS_STALE_TIME_MS = 15 * 1000;

export function handleSettingUnauthorized(error, queryClient, expectedUserId) {
  if (error instanceof ApiError && error.status === 401) {
    if (!expectedUserId) return;
    if (queryClient.getQueryData(authKeys.me())?.id !== expectedUserId) return;
    clearSessionState(queryClient);
  }
}

async function invalidateAfterSettingMutation(queryClient, userId, projectId, setting) {
  if (!userId) return;
  if (queryClient.getQueryData(authKeys.me())?.id !== userId) return;
  queryClient.setQueryData(settingKeys.detail(userId, projectId, setting.key), setting);
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: settingKeys.project(userId, projectId),
    }),
    queryClient.invalidateQueries({
      queryKey: dashboardKeys.project(userId, projectId),
    }),
    queryClient.invalidateQueries({
      queryKey: historyKeys.project(userId, projectId),
    }),
  ]);
}

export function normalizeSettingFilters(filters = {}) {
  const search = typeof filters.search === 'string' ? filters.search.trim() : '';
  const state =
    filters.state === 'enabled' || filters.state === 'disabled' ? filters.state : null;
  const kind = filters.kind ?? null;
  const environment = state ? (filters.environment ?? null) : null;

  return { kind, search, environment, state };
}

export function useProjectSettings(projectId, filters = {}) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const isIdValid = isValidProjectId(projectId);
  const normalized = normalizeSettingFilters(filters);

  return useQuery({
    queryKey: settingKeys.list(userId, projectId, normalized),
    queryFn: async ({ signal }) => {
      try {
        return await listSettingsRequest(projectId, normalized, { signal });
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    enabled: Boolean(userId) && isIdValid,
    staleTime: SETTINGS_STALE_TIME_MS,
  });
}

export function useProjectSetting(projectId, key) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const isIdValid = isValidProjectId(projectId);
  const isKeyValid = isValidSettingKey(key);

  return useQuery({
    queryKey: settingKeys.detail(userId, projectId, key),
    queryFn: async ({ signal }) => {
      try {
        return await getSettingByKeyRequest(projectId, key, { signal });
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    enabled: Boolean(userId) && isIdValid && isKeyValid,
    staleTime: SETTINGS_STALE_TIME_MS,
  });
}

export function useCreateFeatureFlag(projectId) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ key, description, confirmProduction }) => {
      try {
        return await createFeatureFlagRequest(projectId, {
          key,
          description,
          confirmProduction,
        });
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    retry: false,
    onSuccess: (setting) =>
      invalidateAfterSettingMutation(queryClient, userId, projectId, setting),
  });
}

export function useToggleFeatureFlag(projectId) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ key, environment, value, confirmProduction }) => {
      try {
        return await updateFlagValueRequest(projectId, key, {
          environment,
          value,
          confirmProduction,
        });
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    retry: false,
    onSuccess: (setting) =>
      invalidateAfterSettingMutation(queryClient, userId, projectId, setting),
  });
}

export function useCreateConfiguration(projectId) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ key, type, description, values, confirmProduction }) => {
      try {
        return await createConfigurationRequest(projectId, {
          key,
          type,
          description,
          values,
          confirmProduction,
        });
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    retry: false,
    onSuccess: (setting) =>
      invalidateAfterSettingMutation(queryClient, userId, projectId, setting),
  });
}

export function useUpdateConfigurationValue(projectId) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ key, environment, value, type, confirmProduction }) => {
      try {
        return await updateSettingValueRequest(projectId, key, {
          environment,
          value,
          type,
          confirmProduction,
        });
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    retry: false,
    onSuccess: (setting) =>
      invalidateAfterSettingMutation(queryClient, userId, projectId, setting),
  });
}

export function useUpdateSettingDescription(projectId) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ key, description }) => {
      try {
        return await updateSettingDescriptionRequest(projectId, key, description);
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    retry: false,
    onSuccess: (setting) =>
      invalidateAfterSettingMutation(queryClient, userId, projectId, setting),
  });
}

export function useDeleteSetting(projectId) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  return useMutation({
    mutationFn: async ({ key, confirmProduction }) => {
      try {
        return await deleteSettingRequest(projectId, key, { confirmProduction });
      } catch (error) {
        handleSettingUnauthorized(error, queryClient, userId);
        throw error;
      }
    },
    retry: false,
    onSuccess: async (_result, { key }) => {
      if (!userId) return;
      if (queryClient.getQueryData(authKeys.me())?.id !== userId) return;
      queryClient.removeQueries({
        queryKey: settingKeys.detail(userId, projectId, key),
        exact: true,
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: settingKeys.project(userId, projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: dashboardKeys.project(userId, projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: historyKeys.project(userId, projectId),
        }),
      ]);
    },
  });
}
