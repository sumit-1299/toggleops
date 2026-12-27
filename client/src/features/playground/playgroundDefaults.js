export const POLL_INTERVAL_MS = 10 * 1000;
export const CONFIG_REQUEST_TIMEOUT_MS = 5 * 1000;

export function createNullProtoMap(entries = []) {
  const map = Object.create(null);
  for (const [key, value] of entries) {
    Object.defineProperty(map, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return map;
}

export const CONSUMER_DEFAULT_FLAGS = Object.freeze(
  createNullProtoMap([
    ['dark_mode', false],
    ['new_checkout', false],
    ['maintenance_mode', false],
    ['upi_payments', true],
    ['fraud_detection', false],
  ]),
);

export const CONSUMER_DEFAULT_SETTINGS = Object.freeze(
  createNullProtoMap([
    ['welcome_message', 'Welcome'],
    ['show_payment_banner', false],
    ['payment_timeout', 30],
    ['max_retry_attempts', 3],
  ]),
);

export function createDefaultSnapshot() {
  return {
    flags: createNullProtoMap(Object.entries(CONSUMER_DEFAULT_FLAGS)),
    settings: createNullProtoMap(Object.entries(CONSUMER_DEFAULT_SETTINGS)),
  };
}

export function getOwnFlag(flags, key, fallback) {
  if (flags && typeof flags === 'object' && Object.hasOwn(flags, key)) {
    const value = flags[key];
    if (typeof value === 'boolean') {
      return value;
    }
  }
  return fallback;
}

export function getOwnSetting(settings, key, fallback, expectedType) {
  if (settings && typeof settings === 'object' && Object.hasOwn(settings, key)) {
    const value = settings[key];
    if (expectedType === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
      }
      return fallback;
    }
    if (typeof value === expectedType) {
      return value;
    }
  }
  return fallback;
}
