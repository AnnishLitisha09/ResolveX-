import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config();
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGO_URI: z.string().trim().optional().default(''),
    CLIENT_URL: z.string().trim().default('http://localhost:5173'),
    JWT_SECRET: z.string().trim().optional().default(''),
    JWT_EXPIRES_IN: z.string().trim().default('7d'),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    CLOUDINARY_CLOUD_NAME: z.string().trim().optional().default(''),
    CLOUDINARY_API_KEY: z.string().trim().optional().default(''),
    CLOUDINARY_API_SECRET: z.string().trim().optional().default(''),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    SLA_CHECK_INTERVAL_MS: z.coerce.number().int().positive().default(60 * 1000),
    SEED_ADMIN_NAME: z.string().trim().optional().default(''),
    SEED_ADMIN_EMAIL: z.string().trim().optional().default(''),
    SEED_ADMIN_PASSWORD: z.string().trim().optional().default(''),
    SEED_ADMIN_PHONE: z.string().trim().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.MONGO_URI) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MONGO_URI'],
        message: 'MONGO_URI is required in production.',
      });
    }
    if (data.NODE_ENV === 'production' && data.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be at least 32 characters in production.',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = Object.freeze({
  ...parsed.data,
  ALLOWED_ORIGINS: parsed.data.CLIENT_URL.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
});
