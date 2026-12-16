import mongoose from 'mongoose';
import { z } from 'zod';
import {
  IMPACT_LEVEL_LIST,
  INCIDENT_CATEGORIES,
  INCIDENT_STATUS_LIST,
  INCIDENT_STATUSES,
  PRIORITY_LEVEL_LIST,
  RISK_LEVEL_LIST,
} from '../config/incidentConstants.js';

const objectIdString = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid identifier format');

export const createIncidentSchema = {
  body: z.object({
    title: z
      .string()
      .trim()
      .min(5, 'Title must be at least 5 characters')
      .max(150, 'Title cannot exceed 150 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(3000, 'Description cannot exceed 3000 characters'),
    category: z.enum(INCIDENT_CATEGORIES, {
      errorMap: () => ({ message: 'Please select a valid incident category' }),
    }),
    address: z
      .string()
      .trim()
      .min(3, 'Location address must be at least 3 characters')
      .max(300, 'Location address cannot exceed 300 characters'),
    latitude: z.coerce
      .number({ invalid_type_error: 'Latitude must be a valid number' })
      .min(-90, 'Latitude must be between -90 and 90')
      .max(90, 'Latitude must be between -90 and 90'),
    longitude: z.coerce
      .number({ invalid_type_error: 'Longitude must be a valid number' })
      .min(-180, 'Longitude must be between -180 and 180')
      .max(180, 'Longitude must be between -180 and 180'),
    impactLevel: z.enum(IMPACT_LEVEL_LIST).optional().default('MODERATE'),
    affectedPopulation: z.coerce.number().int().min(0).max(1000000).optional().default(10),
    reportedRisk: z.enum(RISK_LEVEL_LIST).optional().default('MODERATE'),
  }),
};

export const listIncidentsQuerySchema = {
  query: z.object({
    search: z.string().trim().max(120).optional().default(''),
    category: z.enum(INCIDENT_CATEGORIES).optional(),
    status: z.enum(INCIDENT_STATUS_LIST).optional(),
    priority: z.enum(PRIORITY_LEVEL_LIST).optional(),
    startDate: z
      .string()
      .trim()
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid startDate')
      .optional(),
    endDate: z
      .string()
      .trim()
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid endDate')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
};

export const incidentIdParamSchema = {
  params: z.object({
    id: objectIdString,
  }),
};

export const updateIncidentStatusSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    status: z.enum(INCIDENT_STATUS_LIST, {
      errorMap: () => ({ message: 'Invalid incident status' }),
    }),
    note: z.string().trim().max(2000, 'Note cannot exceed 2000 characters').optional().default(''),
  }),
};

export const addAdminNoteSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    note: z
      .string()
      .trim()
      .min(2, 'Administrative note must be at least 2 characters')
      .max(2000, 'Administrative note cannot exceed 2000 characters'),
  }),
};

export const assignWorkerSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    workerId: objectIdString,
    note: z.string().trim().max(2000, 'Note cannot exceed 2000 characters').optional().default(''),
  }),
};

export const workerStatusUpdateSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    status: z.enum([INCIDENT_STATUSES.IN_PROGRESS, INCIDENT_STATUSES.RESOLVED], {
      errorMap: () => ({ message: 'Workers can only update status to IN_PROGRESS or RESOLVED' }),
    }),
    note: z.string().trim().max(2000, 'Note cannot exceed 2000 characters').optional().default(''),
  }),
};
