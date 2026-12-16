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

function sanitizeMongoObject(value) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      sanitizeMongoObject(value[i]);
    }
    return value;
  }

  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (
        key.startsWith('$') ||
        key.includes('.') ||
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype'
      ) {
        delete value[key];
      } else {
        sanitizeMongoObject(value[key]);
      }
    }
  }
  return value;
}

function mongoSanitizeMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') sanitizeMongoObject(req.body);
  if (req.query && typeof req.query === 'object') sanitizeMongoObject(req.query);
  if (req.params && typeof req.params === 'object') sanitizeMongoObject(req.params);
  next();
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(attachRequestId);
  app.use(requestLogger);
  app.use(securityHeaders);
  app.use(createCorsMiddleware());

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(mongoSanitizeMiddleware);

  app.use('/api', apiRateLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
