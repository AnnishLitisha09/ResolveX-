export const APP_NAME = import.meta.env.VITE_APP_NAME || 'ResolveX';

export const AUTH_TOKEN_STORAGE_KEY = 'resolvex_auth_token';

export const ROLES = Object.freeze({
  CITIZEN: 'CITIZEN',
  DEPARTMENT_ADMIN: 'DEPARTMENT_ADMIN',
  FIELD_WORKER: 'FIELD_WORKER',
});

export const ROLE_HOME_PATHS = Object.freeze({
  [ROLES.CITIZEN]: '/citizen',
  [ROLES.DEPARTMENT_ADMIN]: '/admin',
  [ROLES.FIELD_WORKER]: '/worker',
});

export function getRoleHomePath(role) {
  return ROLE_HOME_PATHS[role] || '/';
}

export const ROLE_DEFINITIONS = [
  {
    key: ROLES.CITIZEN,
    label: 'Citizen',
    summary: 'Report community incidents with geo-location and track live resolution progress.',
  },
  {
    key: ROLES.DEPARTMENT_ADMIN,
    label: 'Department Admin',
    summary: 'Triage incoming incidents, monitor SLA targets, and dispatch field teams.',
  },
  {
    key: ROLES.FIELD_WORKER,
    label: 'Field Worker',
    summary: 'Receive assigned work orders, update on-site status, and upload resolution proof.',
  },
];

export const INCIDENT_CATEGORIES = [
  'Road Damage',
  'Garbage / Waste',
  'Water Leakage',
  'Streetlight Failure',
  'Drainage Problem',
  'Public Safety',
  'Other',
];

export const INCIDENT_STATUSES = Object.freeze({
  SUBMITTED: 'SUBMITTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  REJECTED: 'REJECTED',
  CLOSED: 'CLOSED',
});

export const INCIDENT_STATUS_LIST = Object.values(INCIDENT_STATUSES);

export const STATUS_LABELS = Object.freeze({
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
  REJECTED: 'Rejected',
  CLOSED: 'Closed',
});

export const WORKFLOW_PROGRESS_STEPS = [
  INCIDENT_STATUSES.SUBMITTED,
  INCIDENT_STATUSES.UNDER_REVIEW,
  INCIDENT_STATUSES.ASSIGNED,
  INCIDENT_STATUSES.IN_PROGRESS,
  INCIDENT_STATUSES.RESOLVED,
  INCIDENT_STATUSES.CLOSED,
];

export const PRIORITY_LEVEL_LIST = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const IMPACT_LEVEL_LIST = ['LOW', 'MODERATE', 'HIGH', 'SEVERE'];
export const RISK_LEVEL_LIST = ['LOW', 'MODERATE', 'HIGH', 'IMMEDIATE'];

export const ASSIGNMENT_STATUSES = Object.freeze({
  ASSIGNED: 'ASSIGNED',
  ACCEPTED: 'ACCEPTED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  REJECTED: 'REJECTED',
});

export const ASSIGNMENT_STATUS_LIST = Object.values(ASSIGNMENT_STATUSES);

export const ASSIGNMENT_STATUS_LABELS = Object.freeze({
  ASSIGNED: 'Pending Acceptance',
  ACCEPTED: 'Accepted',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
});

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_INCIDENT = 5;
