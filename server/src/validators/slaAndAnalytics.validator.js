import { z } from 'zod';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUS_LIST,
  PRIORITY_LEVEL_LIST,
  SLA_EVENT_TYPES,
  SLA_TRACKING_STATUSES,
} from '../config/incidentConstants.js';

const optionalDateString = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : v),
  z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO or YYYY-MM-DD date')
    .optional()
);

const emptyToUndefined = (schema) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema);

export const slaOverviewQuerySchema = {
  query: z.object({
    status: emptyToUndefined(z.enum(SLA_TRACKING_STATUSES).optional()),
    priorityLevel: emptyToUndefined(z.enum(PRIORITY_LEVEL_LIST).optional()),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const overdueIncidentsQuerySchema = {
  query: z.object({
    priorityLevel: emptyToUndefined(z.enum(PRIORITY_LEVEL_LIST).optional()),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const escalationHistoryQuerySchema = {
  query: z.object({
    eventType: emptyToUndefined(z.enum(SLA_EVENT_TYPES).optional()),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
};

export const triggerSlaCheckSchema = {
  body: z
    .object({
      evaluationTime: optionalDateString,
    })
    .optional()
    .default({}),
};

export const updateSlaPolicySchema = {
  params: z.object({
    priorityLevel: z.enum(PRIORITY_LEVEL_LIST),
  }),
  body: z.object({
    responseHours: z.coerce.number().min(0.25).max(168).optional(),
    resolutionHours: z.coerce.number().min(0.5).max(720).optional(),
    warningThresholdPct: z.coerce.number().min(1).max(99).optional(),
    overdueThresholdPct: z.coerce.number().min(50).max(200).optional(),
    escalationThresholdPct: z.coerce.number().min(100).max(500).optional(),
    description: z.string().trim().max(300).optional(),
    isActive: z.boolean().optional(),
  }),
};

export const analyticsOverviewQuerySchema = {
  query: z.object({
    startDate: optionalDateString,
    endDate: optionalDateString,
    category: emptyToUndefined(z.enum(INCIDENT_CATEGORIES).optional()),
  }),
};

export const analyticsTrendsQuerySchema = {
  query: z.object({
    startDate: optionalDateString,
    endDate: optionalDateString,
    granularity: emptyToUndefined(z.enum(['daily', 'weekly']).default('daily')),
    category: emptyToUndefined(z.enum(INCIDENT_CATEGORIES).optional()),
  }),
};

export const mapIncidentsQuerySchema = {
  query: z.object({
    category: emptyToUndefined(z.enum(INCIDENT_CATEGORIES).optional()),
    priority: emptyToUndefined(z.enum(PRIORITY_LEVEL_LIST).optional()),
    status: emptyToUndefined(z.enum(INCIDENT_STATUS_LIST).optional()),
    overdueOnly: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
    limit: z.coerce.number().int().min(1).max(500).default(200),
  }),
};
