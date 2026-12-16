import { ROLES } from '../config/roles.js';
import { RevokedToken } from '../models/RevokedToken.model.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { comparePassword, hashPassword } from '../utils/password.util.js';
import { signAccessToken } from '../utils/token.util.js';

export async function registerCitizen({ fullName, email, password, phone = '', role }) {
  if (role && role !== ROLES.CITIZEN) {
    throw new ApiError(403, 'Public registration is restricted to CITIZEN accounts');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.exists({ email: normalizedEmail });

  if (existingUser) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);

  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    role: ROLES.CITIZEN,
    phone: phone.trim(),
  });

  const token = signAccessToken(user);

  return {
    user: user.toSafeJSON(),
    token,
  };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  const isValidCredentials = user ? await comparePassword(password, user.passwordHash) : false;
  if (!user || !isValidCredentials) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account is deactivated. Please contact an administrator.');
  }

  const token = signAccessToken(user);

  return {
    user: user.toSafeJSON(),
    token,
  };
}

export async function logoutUser({ jti, exp, userId }) {
  if (!jti) {
    return;
  }

  const expiresAt = exp ? new Date(exp * 1000) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await RevokedToken.updateOne(
    { jti },
    { $setOnInsert: { jti, userId, expiresAt } },
    { upsert: true }
  );
}

export async function updateWorkerAvailability({ userId, isAvailable }) {
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { isAvailable } },
    { new: true }
  );

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  return user.toSafeJSON();
}
