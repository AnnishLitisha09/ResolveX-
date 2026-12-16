import mongoose from 'mongoose';
import { z } from 'zod';
import { ASSIGNMENT_STATUS_LIST } from '../config/incidentConstants.js';

const objectIdString = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid identifier format');

export const assignmentIdParamSchema = {
  params: z.object({
    id: objectIdString,
  }),
};

export const createAssignmentSchema = {
  body: z.object({
    incidentId: objectIdString,
    workerId: objectIdString,
    notes: z.string().trim().max(2000).optional().default(''),
  }),
};

export const listAssignmentsQuerySchema = {
  query: z.object({
    status: z.enum(ASSIGNMENT_STATUS_LIST).optional(),
    workerId: objectIdString.optional(),
    incidentId: objectIdString.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export const rejectAssignmentSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    rejectionReason: z
      .string()
      .trim()
      .min(3, 'Please provide a rejection reason (at least 3 characters)')
      .max(1000, 'Rejection reason cannot exceed 1000 characters'),
  }),
};

export const updateAssignmentProgressSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    status: z.enum(ASSIGNMENT_STATUS_LIST).optional(),
    notes: z.string().trim().max(2000).optional().default(''),
    evidencePhase: z.enum(['before', 'after']).optional().default('after'),
  }),
};

export const notificationIdParamSchema = {
  params: z.object({
    id: objectIdString,
  }),
};

export const listNotificationsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};
