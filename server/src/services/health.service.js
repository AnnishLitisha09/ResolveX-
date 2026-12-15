import { env } from '../config/env.js';
import { getDatabaseStatus } from '../config/db.js';
import { isCloudinaryConfigured } from '../config/cloudinary.js';

export async function getHealthStatus() {
  const database = getDatabaseStatus();
  const isHealthy = !database.configured || database.connected;

  return {
    status: isHealthy ? 'ok' : 'degraded',
    service: 'resolvex-api',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database,
    integrations: {
      cloudinaryConfigured: isCloudinaryConfigured(),
    },
  };
}
