import 'dotenv/config';
import { parseEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import app from './app.js';

const SHUTDOWN_TIMEOUT_MS = 10000;

let server = null;
let isShuttingDown = false;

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

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    console.error('Graceful shutdown timed out');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref?.();

  let exitCode = 0;

  try {
    await closeHttpServer(server);
    server = null;
    await disconnectDatabase();
    console.log('Graceful shutdown completed');
  } catch (error) {
    exitCode = 1;
    console.error(
      'Error during graceful shutdown:',
      error instanceof Error ? error.message : 'Unknown error',
    );
  } finally {
    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  }
}

async function startServer() {
  const startupEnv = parseEnv(process.env, { requireDatabase: true });

  await connectDatabase(startupEnv.MONGODB_URI);

  await new Promise((resolve, reject) => {
    const onListenError = (err) => {
      reject(err);
    };

    const httpServer = app.listen(startupEnv.PORT, () => {
      httpServer.off('error', onListenError);
      server = httpServer;
      console.log(`ToggleOps API running on port ${startupEnv.PORT}`);
      resolve();
    });

    httpServer.once('error', onListenError);
  });

  server.on('error', () => {
    console.error('HTTP server encountered a runtime error');
    shutdown('SERVER_ERROR');
  });

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch(async (error) => {
  await disconnectDatabase().catch(() => {});
  console.error(
    'Failed to start ToggleOps API:',
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exit(1);
});
