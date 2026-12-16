import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import {
  confirmLinkDuplicate,
  getDuplicateSuggestions,
  previewDuplicates,
  recalculatePriority,
  rejectDuplicate,
} from '../controllers/intelligence.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  confirmLinkDuplicateSchema,
  duplicateQuerySchema,
  previewDuplicatesSchema,
  recalculatePrioritySchema,
  rejectDuplicateSchema,
} from '../validators/intelligence.validator.js';

const router = Router();

router.use(authenticate);

router.post(
  '/duplicates/preview',
  authorize(ROLES.CITIZEN, ROLES.DEPARTMENT_ADMIN),
  validate(previewDuplicatesSchema),
  previewDuplicates
);

router.get(
  '/duplicates/:incidentId',
  authorize(ROLES.CITIZEN, ROLES.DEPARTMENT_ADMIN),
  validate(duplicateQuerySchema),
  getDuplicateSuggestions
);

router.post(
  '/duplicates/:incidentId/confirm-link',
  authorize(ROLES.CITIZEN, ROLES.DEPARTMENT_ADMIN),
  validate(confirmLinkDuplicateSchema),
  confirmLinkDuplicate
);

router.post(
  '/duplicates/:incidentId/reject',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(rejectDuplicateSchema),
  rejectDuplicate
);

router.post(
  '/priority/:incidentId/recalculate',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(recalculatePrioritySchema),
  recalculatePriority
);

export default router;
