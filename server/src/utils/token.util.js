import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

function getJwtSecret() {
  const secret = env.JWT_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new ApiError(500, 'Authentication token secret is not configured');
  }
  return secret;
}

export function signAccessToken(user) {
  const secret = getJwtSecret();
  const payload = {
    sub: user._id.toString(),
    role: user.role,
    jti: crypto.randomUUID(),
  };

  return jwt.sign(payload, secret, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

export function verifyAccessToken(token) {
  const secret = getJwtSecret();
  try {
    return jwt.verify(token, secret);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Authentication token has expired');
    }
    throw new ApiError(401, 'Invalid authentication token');
  }
}
