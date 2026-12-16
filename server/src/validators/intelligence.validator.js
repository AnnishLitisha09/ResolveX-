import mongoose from 'mongoose';
import { z } from 'zod';
import {
  IMPACT_LEVEL_LIST,
  INCIDENT_CATEGORIES,
  RISK_LEVEL_LIST,
} from '../config/incidentConstants.js';

const objectIdString = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid incident identifier format');

export const incidentIdIntelligenceParamSchema = {
  params: z.object({
    incidentId: objectIdString,
  }),
};

export const duplicateQuerySchema = {
  params: z.object({
    incidentId: objectIdString,
  }),
  query: z.object({
    threshold: z.coerce.number().min(0).max(1).optional(),
  }),
};

export const previewDuplicatesSchema = {
  body: z.object({
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().min(3).max(3000),
    category: z.enum(INCIDENT_CATEGORIES),
    address: z.string().trim().optional().default(''),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    threshold: z.coerce.number().min(0).max(1).optional(),
  }),
};

export const confirmLinkDuplicateSchema = {
  params: z.object({
    incidentId: objectIdString,
  }),
  body: z.object({
    targetIncidentId: objectIdString,
  }),
};

export const rejectDuplicateSchema = {
  params: z.object({
    incidentId: objectIdString,
  }),
  body: z.object({
    suggestedIncidentId: objectIdString,
  }),
};

export const recalculatePrioritySchema = {
  params: z.object({
    incidentId: objectIdString,
  }),
  body: z
    .object({
      impactLevel: z.enum(IMPACT_LEVEL_LIST).optional(),
      affectedPopulation: z.coerce.number().int().min(0).max(1000000).optional(),
      reportedRisk: z.enum(RISK_LEVEL_LIST).optional(),
    })
    .optional()
    .default({}),
};
