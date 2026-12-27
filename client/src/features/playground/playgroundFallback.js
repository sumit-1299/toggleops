import { ApiError } from '../../lib/apiClient.js';
import {
  CONSUMER_DEFAULT_FLAGS,
  CONSUMER_DEFAULT_SETTINGS,
  createDefaultSnapshot,
} from './playgroundDefaults.js';

export function isClientOrAuthError(error) {
  return (
    error instanceof ApiError &&
    typeof error.status === 'number' &&
    error.status >= 400 &&
    error.status < 500
  );
}

export function isOutageError(error) {
  if (!error || !(error instanceof ApiError)) {
    return false;
  }

  if (error.isAborted || isClientOrAuthError(error)) {
    return false;
  }

  if (
    error.isNetworkError ||
    error.isTimeout ||
    error.code === 'SIMULATED_OUTAGE' ||
    error.code === 'INVALID_RESPONSE'
  ) {
    return true;
  }

  return typeof error.status === 'number' && error.status >= 500;
}

/**
 * Pure fallback selection function for the Consumer Playground (R09).
 *
 * Selects between:
 * - 'live'     : Latest valid snapshot for this (userId, projectId, environment)
 * - 'cached'   : API unavailable, serving last valid cached snapshot for the same scope
 * - 'defaults' : API unavailable with no cached snapshot, serving safe app defaults
 * - 'loading'  : Initial load before any response or error
 * - 'error'    : Non-outage failure (400, 401, 403, 404, etc.) — never falls back to cache/defaults
 */
export function resolveConsumerConfigState({
  cachedSnapshot = null,
  error = null,
  defaultSnapshot = createDefaultSnapshot(),
  isSimulatedOutage = false,
} = {}) {
  if (isClientOrAuthError(error)) {
    return {
      source: 'error',
      config: null,
      lastSyncedAt: null,
      error,
      isFallback: false,
    };
  }

  const hasCache = Boolean(
    cachedSnapshot &&
    cachedSnapshot.config &&
    cachedSnapshot.config.flags &&
    cachedSnapshot.config.settings,
  );

  if (!error && !isSimulatedOutage) {
    if (hasCache) {
      return {
        source: 'live',
        config: cachedSnapshot.config,
        lastSyncedAt: cachedSnapshot.syncedAt ?? null,
        error: null,
        isFallback: false,
      };
    }

    return {
      source: 'loading',
      config: defaultSnapshot,
      lastSyncedAt: null,
      error: null,
      isFallback: false,
    };
  }

  if (isSimulatedOutage || isOutageError(error)) {
    if (hasCache) {
      return {
        source: 'cached',
        config: cachedSnapshot.config,
        lastSyncedAt: cachedSnapshot.syncedAt ?? null,
        error,
        isFallback: true,
      };
    }

    return {
      source: 'defaults',
      config: defaultSnapshot,
      lastSyncedAt: null,
      error,
      isFallback: true,
    };
  }

  return {
    source: 'error',
    config: null,
    lastSyncedAt: null,
    error,
    isFallback: false,
  };
}

function resolvePreviewEntry(map, key, defaultValue, expectedType, isServerSnapshot) {
  const hasOwn = Boolean(map) && typeof map === 'object' && Object.hasOwn(map, key);
  if (hasOwn) {
    const raw = map[key];
    const matchesType =
      expectedType === 'number'
        ? typeof raw === 'number' && Number.isFinite(raw)
        : typeof raw === expectedType;
    if (matchesType) {
      return {
        value: raw,
        origin: isServerSnapshot ? 'config' : 'default',
      };
    }
  }

  return {
    value: defaultValue,
    origin: 'default',
  };
}

export function resolveCheckoutPreviewValues(config, source) {
  const isServerSnapshot = source === 'live' || source === 'cached';
  const flags = config?.flags ?? null;
  const settings = config?.settings ?? null;

  const entries = {
    dark_mode: resolvePreviewEntry(
      flags,
      'dark_mode',
      CONSUMER_DEFAULT_FLAGS.dark_mode,
      'boolean',
      isServerSnapshot,
    ),
    new_checkout: resolvePreviewEntry(
      flags,
      'new_checkout',
      CONSUMER_DEFAULT_FLAGS.new_checkout,
      'boolean',
      isServerSnapshot,
    ),
    maintenance_mode: resolvePreviewEntry(
      flags,
      'maintenance_mode',
      CONSUMER_DEFAULT_FLAGS.maintenance_mode,
      'boolean',
      isServerSnapshot,
    ),
    upi_payments: resolvePreviewEntry(
      flags,
      'upi_payments',
      CONSUMER_DEFAULT_FLAGS.upi_payments,
      'boolean',
      isServerSnapshot,
    ),
    fraud_detection: resolvePreviewEntry(
      flags,
      'fraud_detection',
      CONSUMER_DEFAULT_FLAGS.fraud_detection,
      'boolean',
      isServerSnapshot,
    ),
    welcome_message: resolvePreviewEntry(
      settings,
      'welcome_message',
      CONSUMER_DEFAULT_SETTINGS.welcome_message,
      'string',
      isServerSnapshot,
    ),
    show_payment_banner: resolvePreviewEntry(
      settings,
      'show_payment_banner',
      CONSUMER_DEFAULT_SETTINGS.show_payment_banner,
      'boolean',
      isServerSnapshot,
    ),
    payment_timeout: resolvePreviewEntry(
      settings,
      'payment_timeout',
      CONSUMER_DEFAULT_SETTINGS.payment_timeout,
      'number',
      isServerSnapshot,
    ),
    max_retry_attempts: resolvePreviewEntry(
      settings,
      'max_retry_attempts',
      CONSUMER_DEFAULT_SETTINGS.max_retry_attempts,
      'number',
      isServerSnapshot,
    ),
  };

  let configuredCount = 0;
  let defaultCount = 0;
  for (const entry of Object.values(entries)) {
    if (entry.origin === 'config') {
      configuredCount += 1;
    } else {
      defaultCount += 1;
    }
  }

  return { entries, configuredCount, defaultCount };
}
