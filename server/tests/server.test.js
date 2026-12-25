import { EventEmitter } from 'node:events';
import http from 'node:http';

import express from 'express';
import { describe, it, expect, vi } from 'vitest';

import { createServerLifecycle } from '../src/server.js';

function createMockProcess() {
  const handlers = new Map();
  return {
    exit: vi.fn(),
    on: vi.fn((event, handler) => {
      handlers.set(event, handler);
    }),
    emit(event) {
      return handlers.get(event)?.();
    },
  };
}

function createMockLogger() {
  return {
    log: vi.fn(),
    error: vi.fn(),
  };
}

function createMockHttpServer() {
  const server = new EventEmitter();
  server.close = vi.fn((cb) => cb());
  server.closeIdleConnections = vi.fn();
  return server;
}

describe('Server Lifecycle', () => {
  const validEnv = {
    PORT: 5000,
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
    MONGODB_URI: 'mongodb://localhost:27017/toggleops-test',
  };

  it('should start HTTP listener after connecting to the database', async () => {
    const mockHttpServer = createMockHttpServer();
    const app = {
      listen: vi.fn((port, callback) => {
        callback();
        return mockHttpServer;
      }),
    };
    const connectDatabase = vi.fn().mockResolvedValue({ connected: true });
    const disconnectDatabase = vi.fn().mockResolvedValue({ connected: false });
    const processRef = createMockProcess();
    const logger = createMockLogger();

    const lifecycle = createServerLifecycle({
      app,
      parseEnv: vi.fn().mockReturnValue(validEnv),
      connectDatabase,
      disconnectDatabase,
      processRef,
      logger,
    });

    await lifecycle.run();

    expect(connectDatabase).toHaveBeenCalledWith(validEnv.MONGODB_URI);
    expect(app.listen).toHaveBeenCalledWith(5000, expect.any(Function));
    expect(logger.log).toHaveBeenCalledWith('ToggleOps API running on port 5000');
    expect(logger.error).not.toHaveBeenCalled();
    expect(disconnectDatabase).not.toHaveBeenCalled();
    expect(processRef.exit).not.toHaveBeenCalled();
    expect(processRef.on).toHaveBeenCalledWith('SIGINT', expect.any(Function));
    expect(processRef.on).toHaveBeenCalledWith('SIGTERM', expect.any(Function));
  });

  it('should handle Express 5 listen failure on an occupied port and disconnect database', async () => {
    const blocker = http.createServer();
    await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
    const occupiedPort = blocker.address().port;

    const connectDatabase = vi.fn().mockResolvedValue({ connected: true });
    const disconnectDatabase = vi.fn().mockResolvedValue({ connected: false });
    const processRef = createMockProcess();
    const logger = createMockLogger();

    const lifecycle = createServerLifecycle({
      app: express(),
      parseEnv: vi.fn().mockReturnValue({ ...validEnv, PORT: occupiedPort }),
      connectDatabase,
      disconnectDatabase,
      processRef,
      logger,
    });

    try {
      await lifecycle.run();

      expect(connectDatabase).toHaveBeenCalledTimes(1);
      expect(disconnectDatabase).toHaveBeenCalledTimes(1);
      expect(logger.log).not.toHaveBeenCalledWith(
        expect.stringContaining('ToggleOps API running'),
      );
      expect(logger.error).toHaveBeenCalledWith(
        'Failed to start ToggleOps API:',
        expect.stringContaining('EADDRINUSE'),
      );
      expect(processRef.exit).toHaveBeenCalledWith(1);
      expect(processRef.on).not.toHaveBeenCalled();
    } finally {
      await new Promise((resolve) => blocker.close(resolve));
    }
  });

  it('should disconnect database and exit non-zero on mocked listen callback error', async () => {
    const app = {
      listen: vi.fn((port, callback) => {
        callback(new Error('listen EADDRINUSE: address already in use'));
        return createMockHttpServer();
      }),
    };
    const connectDatabase = vi.fn().mockResolvedValue({ connected: true });
    const disconnectDatabase = vi.fn().mockResolvedValue({ connected: false });
    const processRef = createMockProcess();
    const logger = createMockLogger();

    const lifecycle = createServerLifecycle({
      app,
      parseEnv: vi.fn().mockReturnValue(validEnv),
      connectDatabase,
      disconnectDatabase,
      processRef,
      logger,
    });

    await lifecycle.run();

    expect(disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(logger.log).not.toHaveBeenCalled();
    expect(processRef.exit).toHaveBeenCalledWith(1);
  });

  it('should exit non-zero after runtime HTTP server error even when cleanup succeeds', async () => {
    const mockHttpServer = createMockHttpServer();
    const app = {
      listen: vi.fn((port, callback) => {
        callback();
        return mockHttpServer;
      }),
    };
    const connectDatabase = vi.fn().mockResolvedValue({ connected: true });
    const disconnectDatabase = vi.fn().mockResolvedValue({ connected: false });
    const processRef = createMockProcess();
    const logger = createMockLogger();

    const lifecycle = createServerLifecycle({
      app,
      parseEnv: vi.fn().mockReturnValue(validEnv),
      connectDatabase,
      disconnectDatabase,
      processRef,
      logger,
    });

    await lifecycle.run();

    mockHttpServer.emit('error', new Error('runtime socket error'));
    await new Promise((resolve) => setImmediate(resolve));

    expect(logger.error).toHaveBeenCalledWith('HTTP server encountered a runtime error');
    expect(mockHttpServer.close).toHaveBeenCalledTimes(1);
    expect(mockHttpServer.closeIdleConnections).toHaveBeenCalledTimes(1);
    expect(disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith('Graceful shutdown completed');
    expect(processRef.exit).toHaveBeenCalledWith(1);
  });

  it('should shut down cleanly with exit code 0 on SIGINT and ignore duplicate signals', async () => {
    const mockHttpServer = createMockHttpServer();
    const app = {
      listen: vi.fn((port, callback) => {
        callback();
        return mockHttpServer;
      }),
    };
    const connectDatabase = vi.fn().mockResolvedValue({ connected: true });
    const disconnectDatabase = vi.fn().mockResolvedValue({ connected: false });
    const processRef = createMockProcess();
    const logger = createMockLogger();

    const lifecycle = createServerLifecycle({
      app,
      parseEnv: vi.fn().mockReturnValue(validEnv),
      connectDatabase,
      disconnectDatabase,
      processRef,
      logger,
    });

    await lifecycle.run();

    processRef.emit('SIGINT');
    processRef.emit('SIGTERM');
    await new Promise((resolve) => setImmediate(resolve));

    expect(mockHttpServer.close).toHaveBeenCalledTimes(1);
    expect(mockHttpServer.closeIdleConnections).toHaveBeenCalledTimes(1);
    expect(disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith('Graceful shutdown completed');
    expect(processRef.exit).toHaveBeenCalledTimes(1);
    expect(processRef.exit).toHaveBeenCalledWith(0);
  });
});
