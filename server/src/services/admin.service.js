import { ROLES } from '../config/roles.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { hashPassword } from '../utils/password.util.js';

export async function listUsers({ role } = {}) {
  const filter = role ? { role } : {};
  const users = await User.find(filter).sort({ createdAt: -1 });
  return {
    users: users.map((user) => user.toSafeJSON()),
    total: users.length,
  };
}

export async function createFieldWorker({
  fullName,
  email,
  password,
  phone = '',
  skills = [],
  isAvailable = true,
  baseLocation,
}) {
  const normalizedEmail = email.trim().toLowerCase();
  const exists = await User.exists({ email: normalizedEmail });
  if (exists) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const worker = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    role: ROLES.FIELD_WORKER,
    phone: phone.trim(),
    skills,
    isAvailable,
    ...(baseLocation ? { baseLocation } : {}),
  });

  return worker.toSafeJSON();
}
