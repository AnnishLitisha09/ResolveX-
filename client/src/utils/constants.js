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
