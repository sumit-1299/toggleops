import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10000;

function closeHttpServer(httpServer) {
  return new Promise((resolve, reject) => {
    if (!httpServer) {
      resolve();
      return;
    }

    httpServer.close((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });

    httpServer.closeIdleConnections?.();
  });
}

export function createServerLifecycle({
  app,
  parseEnv,
  connectDatabase,
  disconnectDatabase,
  envSource = process.env,
  processRef = process,
  logger = console,
  shutdownTimeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
}) {
  let server = null;
  let isShuttingDown = false;

  async function shutdown(signal, initialExitCode = 0) {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    logger.log(`Received ${signal}. Starting graceful shutdown...`);

    const forceExitTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out');
      processRef.exit(1);
    }, shutdownTimeoutMs);
    forceExitTimer.unref?.();

    let exitCode = initialExitCode;

    try {
      await closeHttpServer(server);
      server = null;
      await disconnectDatabase();
      logger.log('Graceful shutdown completed');
    } catch (error) {
      exitCode = 1;
      logger.error(
        'Error during graceful shutdown:',
        error instanceof Error ? error.message : 'Unknown error',
      );
    } finally {
      clearTimeout(forceExitTimer);
      processRef.exit(exitCode);
    }
  }

  async function start() {
    const startupEnv = parseEnv(envSource, { requireDatabase: true, requireAuth: true });

    await connectDatabase(startupEnv.MONGODB_URI);

    let resolveListen;
    let rejectListen;

    const listenPromise = new Promise((resolve, reject) => {
      resolveListen = resolve;
      rejectListen = reject;
    });

    const httpServer = app.listen(startupEnv.PORT, (error) => {
      if (error) {
        rejectListen(error);
        return;
      }

      resolveListen();
    });

    await listenPromise;
    server = httpServer;
    logger.log(`ToggleOps API running on port ${startupEnv.PORT}`);

    server.on('error', () => {
      logger.error('HTTP server encountered a runtime error');
      shutdown('SERVER_ERROR', 1);
    });

    processRef.on('SIGINT', () => shutdown('SIGINT'));
    processRef.on('SIGTERM', () => shutdown('SIGTERM'));
  }

  async function run() {
    try {
      await start();
    } catch (error) {
      await disconnectDatabase().catch(() => {});
      logger.error(
        'Failed to start ToggleOps API:',
        error instanceof Error ? error.message : 'Unknown error',
      );
      processRef.exit(1);
    }
  }

  return {
    start,
    run,
    shutdown,
  };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  await import('dotenv/config');
  const { parseEnv } = await import('./config/env.js');
  const { connectDatabase, disconnectDatabase } = await import('./config/database.js');
  const { default: app } = await import('./app.js');

  const lifecycle = createServerLifecycle({
    app,
    parseEnv,
    connectDatabase,
    disconnectDatabase,
  });

  await lifecycle.run();
}
