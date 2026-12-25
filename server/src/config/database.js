import mongoose from 'mongoose';

import env, { isValidMongoUri } from './env.js';

export const SERVER_SELECTION_TIMEOUT_MS = 5000;
export const PING_TIMEOUT_MS = 2000;

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;

  return {
    connected: readyState === 1,
    state: READY_STATE_LABELS[readyState] ?? 'disconnected',
  };
}

export async function connectDatabase(uri = env.MONGODB_URI) {
  if (!isValidMongoUri(uri)) {
    throw new Error('MongoDB connection URI is missing or invalid');
  }

  if (mongoose.connection.readyState === 1) {
    return getDatabaseStatus();
  }

  try {
    await mongoose.connect(uri.trim(), {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    });
  } catch {
    throw new Error('Failed to connect to MongoDB');
  }

  return getDatabaseStatus();
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState === 0) {
    return getDatabaseStatus();
  }

  try {
    await mongoose.disconnect();
  } catch {
    throw new Error('Failed to disconnect from MongoDB');
  }

  return getDatabaseStatus();
}

export async function pingDatabase(timeoutMs = PING_TIMEOUT_MS) {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }

  let timeoutId;

  const pingPromise = Promise.resolve()
    .then(() => mongoose.connection.db.admin().ping())
    .then((result) => result?.ok === 1)
    .catch(() => false);

  const timeoutPromise = new Promise((resolve) => {
    timeoutId = setTimeout(() => resolve(false), timeoutMs);
    timeoutId.unref?.();
  });

  try {
    return await Promise.race([pingPromise, timeoutPromise]);
  } finally {
    clearTimeout(timeoutId);
  }
}
