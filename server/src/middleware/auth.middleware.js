import { RevokedToken } from '../models/RevokedToken.model.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/token.util.js';

function extractBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string') {
    return null;
  }
  const [scheme, token] = authorizationHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return null;
  }
  return token.trim();
}

export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    throw new ApiError(401, 'Authentication token is required');
  }

  const decoded = verifyAccessToken(token);

  if (decoded.jti) {
    const isRevoked = await RevokedToken.exists({ jti: decoded.jti });
    if (isRevoked) {
      throw new ApiError(401, 'Authentication token has been revoked');
    }
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'User associated with this token no longer exists');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account is deactivated. Please contact an administrator.');
  }

  req.user = user;
  req.auth = {
    jti: decoded.jti || null,
    exp: decoded.exp || null,
  };

  next();
});

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to access this resource'));
    }

    return next();
  };
}
