import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

function normalizeError(err) {
  if (err instanceof ApiError) {
    return err;
  }

  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'root',
      message: issue.message,
    }));
    return new ApiError(400, 'Validation failed', errors);
  }

  if (err?.type === 'entity.parse.failed') {
    return new ApiError(400, 'Malformed JSON request body');
  }

  if (err?.name === 'CastError') {
    return new ApiError(400, `Invalid value for ${err.path}: ${err.value}`);
  }

  if (err?.name === 'ValidationError' && err.errors) {
    const errors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new ApiError(400, 'Database validation failed', errors);
  }

  if (err?.code === 11000) {
    const duplicateFields = Object.keys(err.keyPattern || {});
    const message = duplicateFields.length
      ? `Duplicate value for field(s): ${duplicateFields.join(', ')}`
      : 'Duplicate resource error';
    return new ApiError(409, message);
  }

  const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
  const message =
    statusCode === 500 && env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err?.message || 'Internal server error';

  return new ApiError(statusCode, message);
}

export function errorHandler(err, req, res, _next) {
  const normalizedError = normalizeError(err);

  if (env.NODE_ENV !== 'test' && normalizedError.statusCode >= 500) {
    console.error(`[Error] [${req.id || '-'}]`, err);
  }

  const responsePayload = {
    success: false,
    statusCode: normalizedError.statusCode,
    message: normalizedError.message,
    errors: normalizedError.errors,
    requestId: req.id || null,
  };

  if (env.NODE_ENV === 'development' && err?.stack) {
    responsePayload.stack = err.stack;
  }

  res.status(normalizedError.statusCode).json(responsePayload);
}
