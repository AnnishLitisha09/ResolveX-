import { z } from 'zod';
import { ROLE_LIST } from '../config/roles.js';

export const listUsersQuerySchema = {
  query: z.object({
    role: z.enum(ROLE_LIST).optional(),
  }),
};

export const createFieldWorkerSchema = {
  body: z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z
      .string()
      .trim()
      .email('Please provide a valid email address')
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .max(128)
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    phone: z.string().trim().max(20).optional().default(''),
    skills: z.array(z.string().trim().min(1)).optional().default([]),
    isAvailable: z.boolean().optional().default(true),
    baseLocation: z
      .object({
        address: z.string().trim().max(300).optional().default(''),
        latitude: z.number().min(-90).max(90).nullable().optional().default(null),
        longitude: z.number().min(-180).max(180).nullable().optional().default(null),
      })
      .optional(),
  }),
};
