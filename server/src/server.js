import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { initSocketServer } from './sockets/index.js';
import { startBackgroundJobs, stopBackgroundJobs } from './jobs/index.js';

async function bootstrap() {
  await connectDatabase();

  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    console.info(
      `[Server] ResolveX API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`
    );
    startBackgroundJobs();
  });

  const shutdown = async (signal) => {
    console.info(`[Server] ${signal} received. Starting graceful shutdown...`);
    stopBackgroundJobs();

    io.close();

    httpServer.close(async (closeError) => {
      if (closeError) {
        console.error('[Server] Error closing HTTP server:', closeError);
        process.exit(1);
      }

      try {
        await disconnectDatabase();
        console.info('[Server] Shutdown complete.');
        process.exit(0);
      } catch (dbError) {
        console.error('[Server] Error disconnecting database:', dbError);
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('[Server] Failed to start:', error);
  process.exit(1);
});
