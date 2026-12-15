import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { ROLES } from '../config/roles.js';
import { User } from '../models/User.model.js';
import { hashPassword } from '../utils/password.util.js';

const seedSchema = z.object({
  fullName: z.string().trim().min(2, 'SEED_ADMIN_NAME must be at least 2 characters'),
  email: z
    .string()
    .trim()
    .email('SEED_ADMIN_EMAIL must be a valid email')
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(8, 'SEED_ADMIN_PASSWORD must be at least 8 characters')
    .regex(/[A-Z]/, 'SEED_ADMIN_PASSWORD must include an uppercase letter')
    .regex(/[a-z]/, 'SEED_ADMIN_PASSWORD must include a lowercase letter')
    .regex(/[0-9]/, 'SEED_ADMIN_PASSWORD must include a number'),
  phone: z.string().trim().optional().default(''),
});

export async function seedInitialAdmin(overrides = {}) {
  const input = {
    fullName: overrides.fullName ?? env.SEED_ADMIN_NAME,
    email: overrides.email ?? env.SEED_ADMIN_EMAIL,
    password: overrides.password ?? env.SEED_ADMIN_PASSWORD,
    phone: overrides.phone ?? env.SEED_ADMIN_PHONE,
  };

  const validated = seedSchema.parse(input);
  const existing = await User.findOne({ email: validated.email });

  if (existing) {
    if (existing.role !== ROLES.DEPARTMENT_ADMIN) {
      throw new Error(
        `User with email ${validated.email} already exists with role ${existing.role}`
      );
    }
    return { created: false, user: existing.toSafeJSON() };
  }

  const passwordHash = await hashPassword(validated.password);
  const admin = await User.create({
    fullName: validated.fullName,
    email: validated.email,
    passwordHash,
    role: ROLES.DEPARTMENT_ADMIN,
    phone: validated.phone,
    isActive: true,
  });

  return { created: true, user: admin.toSafeJSON() };
}

async function runCli() {
  if (!env.MONGO_URI) {
    console.error('[Seed] MONGO_URI is required in server/.env before running seed:admin.');
    process.exit(1);
  }

  try {
    await connectDatabase(env.MONGO_URI);
    const result = await seedInitialAdmin();
    if (result.created) {
      console.info(`[Seed] Initial DEPARTMENT_ADMIN created: ${result.user.email}`);
    } else {
      console.info(`[Seed] DEPARTMENT_ADMIN already exists: ${result.user.email}`);
    }
  } catch (error) {
    console.error('[Seed] Failed to seed initial admin:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

const isExecutedDirectly =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isExecutedDirectly) {
  runCli();
}
