import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import { authKeys } from '../auth/authKeys.js';
import { useCurrentUser } from '../auth/useAuth.js';
import { environmentSchema } from '../dashboard/dashboardSchemas.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import { getConsumerConfigRequest } from './playgroundApi.js';
import {
  CONFIG_REQUEST_TIMEOUT_MS,
  POLL_INTERVAL_MS,
  createDefaultSnapshot,
} from './playgroundDefaults.js';
import {
  isClientOrAuthError,
  isOutageError,
  resolveConsumerConfigState,
} from './playgroundFallback.js';
import { playgroundKeys } from './playgroundKeys.js';
import { handlePlaygroundUnauthorized } from './playgroundUtils.js';

function createSimulatedOutageError() {
  return new ApiError('API outage simulation is active.', {
    status: null,
    code: 'SIMULATED_OUTAGE',
  });
}

export function usePlaygroundConfig(projectId, environment) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;

  const isIdValid = isValidProjectId(projectId);
  const isEnvValid = environmentSchema.safeParse(environment).success;
  const canFetch = Boolean(userId) && isIdValid && isEnvValid;

  const scopeKey = canFetch ? `${userId}:${projectId}:${environment}` : '';
  const snapshotKey = useMemo(
    () => (canFetch ? playgroundKeys.snapshot(userId, projectId, environment) : null),
    [canFetch, userId, projectId, environment],
  );
  const defaultSnapshot = useMemo(() => createDefaultSnapshot(), []);

  const [paused, setPaused] = useState(false);
  const [simulatedOutage, setSimulatedOutage] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [recoveredScopeKey, setRecoveredScopeKey] = useState(null);
  const [fetchingScopeKey, setFetchingScopeKey] = useState(null);
  const [, setCacheRevision] = useState(0);

  const requestIdRef = useRef(0);
  const inFlightRef = useRef(false);
  const activeScopeRef = useRef(scopeKey);
  const activeControllerRef = useRef(null);
  const simulatedOutageRef = useRef(simulatedOutage);
  const errorStateRef = useRef(errorState);
  const fallbackActiveByScopeRef = useRef(new Map());

  const pausedRef = useRef(paused);

  useEffect(() => {
    activeScopeRef.current = scopeKey;
  }, [scopeKey]);

  useEffect(() => {
    simulatedOutageRef.current = simulatedOutage;
  }, [simulatedOutage]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    errorStateRef.current = errorState;
  }, [errorState]);

  const executeFetch = useCallback(
    async ({ manual = false } = {}) => {
      if (!canFetch || !snapshotKey) {
        return;
      }

      if (simulatedOutageRef.current) {
        fallbackActiveByScopeRef.current.set(scopeKey, true);
        setRecoveredScopeKey((prev) => (prev === scopeKey ? null : prev));
        setErrorState({ scopeKey, error: createSimulatedOutageError() });
        return;
      }

      if (inFlightRef.current) {
        return;
      }

      const currentRequestId = requestIdRef.current + 1;
      requestIdRef.current = currentRequestId;
      inFlightRef.current = true;

      const controller = new AbortController();
      activeControllerRef.current = controller;

      const requestScope = scopeKey;
      const requestUserId = userId;
      const requestProjectId = projectId;
      const requestEnvironment = environment;
      const requestSnapshotKey = snapshotKey;

      if (manual) {
        setFetchingScopeKey(requestScope);
      }

      try {
        const config = await getConsumerConfigRequest(
          requestProjectId,
          requestEnvironment,
          {
            signal: controller.signal,
            timeoutMs: CONFIG_REQUEST_TIMEOUT_MS,
          },
        );

        // Discard stale, cancelled, cross-scope, cross-user, or post-outage responses.
        if (
          requestIdRef.current !== currentRequestId ||
          activeScopeRef.current !== requestScope ||
          simulatedOutageRef.current ||
          queryClient.getQueryData(authKeys.me())?.id !== requestUserId
        ) {
          return;
        }

        const wasFallback = fallbackActiveByScopeRef.current.get(requestScope) === true;
        fallbackActiveByScopeRef.current.set(requestScope, false);

        queryClient.setQueryData(requestSnapshotKey, {
          config,
          syncedAt: new Date().toISOString(),
        });

        setErrorState((prev) => (prev?.scopeKey === requestScope ? null : prev));
        setRecoveredScopeKey(wasFallback ? requestScope : null);
        setCacheRevision((rev) => rev + 1);
      } catch (error) {
        if (
          requestIdRef.current !== currentRequestId ||
          activeScopeRef.current !== requestScope ||
          error?.code === 'ABORTED' ||
          controller.signal.aborted
        ) {
          return;
        }

        if (error instanceof ApiError && error.status === 401) {
          handlePlaygroundUnauthorized(error, queryClient, requestUserId);
          setErrorState({ scopeKey: requestScope, error });
          return;
        }

        // If the user switched accounts while the request was in flight, discard.
        if (queryClient.getQueryData(authKeys.me())?.id !== requestUserId) {
          return;
        }

        if (simulatedOutageRef.current) {
          fallbackActiveByScopeRef.current.set(requestScope, true);
          setRecoveredScopeKey((prev) => (prev === requestScope ? null : prev));
          setErrorState({ scopeKey: requestScope, error: createSimulatedOutageError() });
          return;
        }

        if (!isOutageError(error)) {
          // 403, 404, 400: clear affected snapshot and never fall back.
          fallbackActiveByScopeRef.current.set(requestScope, false);
          queryClient.removeQueries({ queryKey: requestSnapshotKey, exact: true });
          setRecoveredScopeKey((prev) => (prev === requestScope ? null : prev));
          setErrorState({ scopeKey: requestScope, error });
          setCacheRevision((rev) => rev + 1);
          return;
        }

        fallbackActiveByScopeRef.current.set(requestScope, true);
        setRecoveredScopeKey((prev) => (prev === requestScope ? null : prev));
        setErrorState({ scopeKey: requestScope, error });
      } finally {
        if (requestIdRef.current === currentRequestId) {
          inFlightRef.current = false;
          activeControllerRef.current = null;
          setFetchingScopeKey((prev) => (prev === requestScope ? null : prev));
        }
      }
    },
    [canFetch, snapshotKey, scopeKey, userId, projectId, environment, queryClient],
  );

  // Fetch immediately when scope changes and abort on unmount / scope switch.
  useEffect(() => {
    if (!canFetch) {
      return undefined;
    }

    activeScopeRef.current = scopeKey;
    if (simulatedOutageRef.current) {
      fallbackActiveByScopeRef.current.set(scopeKey, true);
      return undefined;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        void executeFetch({ manual: false });
      }
    });

    return () => {
      cancelled = true;
      requestIdRef.current += 1;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
      inFlightRef.current = false;
    };
  }, [canFetch, scopeKey, executeFetch]);

  // Automatic 10-second polling interval with StrictMode-safe cleanup.
  useEffect(() => {
    if (!canFetch || paused || simulatedOutage) {
      return undefined;
    }

    const activeError = errorState?.scopeKey === scopeKey ? errorState.error : null;
    if (activeError && !isOutageError(activeError)) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      void executeFetch({ manual: false });
    }, POLL_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [canFetch, paused, simulatedOutage, errorState, scopeKey, executeFetch]);

  const refresh = useCallback(() => {
    if (!canFetch) return;
    void executeFetch({ manual: true });
  }, [canFetch, executeFetch]);

  const togglePaused = useCallback(() => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (!next && canFetch && !simulatedOutageRef.current) {
      void executeFetch({ manual: true });
    }
  }, [canFetch, executeFetch]);

  const toggleSimulatedOutage = useCallback(() => {
    const next = !simulatedOutageRef.current;
    simulatedOutageRef.current = next;
    setSimulatedOutage(next);

    if (next) {
      // Invalidate and abort any in-flight request so it cannot override the outage.
      requestIdRef.current += 1;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
      inFlightRef.current = false;
      setFetchingScopeKey(null);
      if (canFetch) {
        const currentError =
          errorStateRef.current?.scopeKey === scopeKey
            ? errorStateRef.current.error
            : null;
        if (!isClientOrAuthError(currentError)) {
          fallbackActiveByScopeRef.current.set(scopeKey, true);
          setRecoveredScopeKey((current) => (current === scopeKey ? null : current));
          setErrorState({ scopeKey, error: createSimulatedOutageError() });
        }
      }
    } else if (canFetch) {
      // Keep fallback active until the recovery request succeeds with valid data.
      void executeFetch({ manual: true });
    }
  }, [canFetch, scopeKey, executeFetch]);

  const clearCachedSnapshot = useCallback(() => {
    if (!canFetch || !snapshotKey) return;
    queryClient.removeQueries({ queryKey: snapshotKey, exact: true });
    if (simulatedOutageRef.current) {
      fallbackActiveByScopeRef.current.set(scopeKey, true);
      setErrorState({ scopeKey, error: createSimulatedOutageError() });
    }
    setRecoveredScopeKey((prev) => (prev === scopeKey ? null : prev));
    setCacheRevision((rev) => rev + 1);
  }, [canFetch, snapshotKey, scopeKey, queryClient]);

  const cachedSnapshot = snapshotKey
    ? (queryClient.getQueryData(snapshotKey) ?? null)
    : null;
  const activeError =
    canFetch && errorState?.scopeKey === scopeKey ? errorState.error : null;
  const effectiveError = isClientOrAuthError(activeError)
    ? activeError
    : simulatedOutage && canFetch
      ? createSimulatedOutageError()
      : activeError;

  const resolved = resolveConsumerConfigState({
    cachedSnapshot,
    error: effectiveError,
    defaultSnapshot,
    isSimulatedOutage: simulatedOutage && canFetch,
  });

  const isFetching = canFetch && fetchingScopeKey === scopeKey;
  const justRecovered =
    canFetch &&
    recoveredScopeKey === scopeKey &&
    !effectiveError &&
    !simulatedOutage &&
    resolved.source === 'live';

  return {
    ...resolved,
    hasCachedSnapshot: cachedSnapshot !== null,
    isFetching,
    paused,
    simulatedOutage,
    justRecovered,
    pollIntervalMs: POLL_INTERVAL_MS,
    refresh,
    togglePaused,
    toggleSimulatedOutage,
    clearCachedSnapshot,
  };
}
