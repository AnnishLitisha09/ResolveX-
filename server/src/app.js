import express from 'express';
import { attachRequestId, requestLogger } from './middleware/requestLogger.middleware.js';
import {
  apiRateLimiter,
  createCorsMiddleware,
  securityHeaders,
} from './middleware/security.middleware.js';
import { notFoundHandler } from './middleware/notFound.middleware.js';
import { errorHandler } from './middleware/error.middleware.js';
import apiRouter from './routes/index.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(attachRequestId);
  app.use(requestLogger);
  app.use(securityHeaders);
  app.use(createCorsMiddleware());

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.use('/api', apiRateLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
