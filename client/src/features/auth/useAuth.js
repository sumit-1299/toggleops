import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import {
  getCurrentUserRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
} from './authApi.js';
import { authKeys } from './authKeys.js';
import { clearProtectedQueries, clearSessionState } from './authUtils.js';

const SESSION_STALE_TIME_MS = 5 * 60 * 1000;
const SESSION_GC_TIME_MS = 10 * 60 * 1000;

export function useCurrentUser() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: authKeys.me(),
    queryFn: async ({ signal }) => {
      try {
        return await getCurrentUserRequest({ signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          clearProtectedQueries(queryClient);
          return null;
        }
        throw error;
      }
    },
    staleTime: SESSION_STALE_TIME_MS,
    gcTime: SESSION_GC_TIME_MS,
    refetchOnWindowFocus: false,
  });

  const user = query.data ?? null;

  return {
    ...query,
    user,
    isAuthenticated: Boolean(user),
    isUnauthenticated: query.isSuccess && user === null,
    isSessionError: query.isError,
  };
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ email, password }) => loginRequest({ email, password }),
    retry: false,
    onSuccess: (user) => {
      clearProtectedQueries(queryClient);
      queryClient.setQueryData(authKeys.me(), user);
    },
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: ({ name, email, password }) => registerRequest({ name, email, password }),
    retry: false,
  });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => logoutRequest(),
    retry: false,
    onSuccess: () => {
      clearSessionState(queryClient);
    },
  });
}
