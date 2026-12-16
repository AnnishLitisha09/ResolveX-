import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { getRecommendedWorkers } from '../controllers/assignment.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { incidentIdIntelligenceParamSchema } from '../validators/intelligence.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/recommend/:incidentId',
  authorize(ROLES.DEPARTMENT_ADMIN),
  validate(incidentIdIntelligenceParamSchema),
  getRecommendedWorkers
);

export default router;
