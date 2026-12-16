import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import {
  assignWorker,
  changeIncidentStatus,
  createIncident,
  getAllIncidents,
  getAnalytics,
  getAssignedIncidents,
  getIncidentById,
  getMap,
  getMyIncidents,
  postAdminNote,
  workerUpdateStatus,
} from '../controllers/incident.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { uploadIncidentImages } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  addAdminNoteSchema,
  assignWorkerSchema,
  createIncidentSchema,
  incidentIdParamSchema,
  listIncidentsQuerySchema,
  updateIncidentStatusSchema,
  workerStatusUpdateSchema,
} from '../validators/incident.validator.js';
import { mapIncidentsQuerySchema } from '../validators/slaAndAnalytics.validator.js';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorize(ROLES.CITIZEN),
  uploadIncidentImages,
  validate(createIncidentSchema),
  createIncident
);

router.get(
  '/my',
  authorize(ROLES.CITIZEN),
  validate(listIncidentsQuerySchema),
  getMyIncidents
);

router.get(
  '/assigned',
  authorize(ROLES.FIELD_WORKER),
  validate(listIncidentsQuerySchema),
  getAssignedIncidents
);

router.get('/analytics', authorize(ROLES.DEPARTMENT_ADMIN), getAnalytics);

router.get(
  '/map',
  authorize(ROLES.CITIZEN, ROLES.DEPARTMENT_ADMIN, ROLES.FIELD_WORKER),
  validate(mapIncidentsQuerySchema),
  getMap
);

router.get(
  '/',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(listIncidentsQuerySchema),
  getAllIncidents
);

router.get(
  '/:id',
  authorize(ROLES.CITIZEN, ROLES.DEPARTMENT_ADMIN, ROLES.FIELD_WORKER),
  validate(incidentIdParamSchema),
  getIncidentById
);

router.patch(
  '/:id/status',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(updateIncidentStatusSchema),
  changeIncidentStatus
);

router.patch(
  '/:id/assign',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(assignWorkerSchema),
  assignWorker
);

router.patch(
  '/:id/worker-status',
  authorize(ROLES.FIELD_WORKER),
  uploadIncidentImages,
  validate(workerStatusUpdateSchema),
  workerUpdateStatus
);

router.post(
  '/:id/notes',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(addAdminNoteSchema),
  postAdminNote
);

export default router;
