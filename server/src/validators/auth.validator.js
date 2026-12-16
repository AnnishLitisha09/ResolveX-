import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password cannot exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const registerSchema = {
  body: z.object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    email: z
      .string()
      .trim()
      .email('Please provide a valid email address')
      .transform((value) => value.toLowerCase()),
    password: passwordSchema,
    phone: z.string().trim().max(20, 'Phone number cannot exceed 20 characters').optional().default(''),
    role: z.string().trim().optional(),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z
      .string()
      .trim()
      .email('Please provide a valid email address')
      .transform((value) => value.toLowerCase()),
    password: z.string().min(1, 'Password is required'),
  }),
};

export const updateAvailabilitySchema = {
  body: z.object({
    isAvailable: z.boolean(),
  }),
};
