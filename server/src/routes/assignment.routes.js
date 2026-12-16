import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import {
  acceptWorkerAssignment,
  assignWorker,
  getAllAssignments,
  getAssignmentById,
  getMyAssignments,
  getRecommendedWorkers,
  rejectWorkerAssignment,
  updateWorkerAssignmentStatus,
} from '../controllers/assignment.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { uploadIncidentImages } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  assignmentIdParamSchema,
  createAssignmentSchema,
  listAssignmentsQuerySchema,
  rejectAssignmentSchema,
  updateAssignmentProgressSchema,
} from '../validators/assignment.validator.js';
import { incidentIdIntelligenceParamSchema } from '../validators/intelligence.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/recommend/:incidentId',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(incidentIdIntelligenceParamSchema),
  getRecommendedWorkers
);

router.get(
  '/my',
  authorize(ROLES.FIELD_WORKER),
  validate(listAssignmentsQuerySchema),
  getMyAssignments
);

router.post(
  '/',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(createAssignmentSchema),
  assignWorker
);

router.get(
  '/',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(listAssignmentsQuerySchema),
  getAllAssignments
);

router.get(
  '/:id',
  authorize(ROLES.DEPARTMENT_ADMIN, ROLES.FIELD_WORKER),
  validate(assignmentIdParamSchema),
  getAssignmentById
);

router.patch(
  '/:id/accept',
  authorize(ROLES.FIELD_WORKER),
  validate(assignmentIdParamSchema),
  acceptWorkerAssignment
);

router.patch(
  '/:id/reject',
  authorize(ROLES.FIELD_WORKER),
  validate(rejectAssignmentSchema),
  rejectWorkerAssignment
);

router.patch(
  '/:id/status',
  authorize(ROLES.FIELD_WORKER),
  uploadIncidentImages,
  validate(updateAssignmentProgressSchema),
  updateWorkerAssignmentStatus
);

export default router;
