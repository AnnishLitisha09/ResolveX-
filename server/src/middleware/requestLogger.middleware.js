import crypto from 'node:crypto';
import morgan from 'morgan';
import { env } from '../config/env.js';

export function attachRequestId(req, res, next) {
  const incomingId = req.headers['x-request-id'];
  const requestId = typeof incomingId === 'string' && incomingId.trim()
    ? incomingId.trim()
    : crypto.randomUUID();

  req.id = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

morgan.token('id', (req) => req.id || '-');

export const requestLogger = morgan(
  env.NODE_ENV === 'production'
    ? ':id :remote-addr :method :url :status :res[content-length] - :response-time ms'
    : '[:id] :method :url :status :response-time ms',
  {
    skip: () => env.NODE_ENV === 'test',
  }
);
