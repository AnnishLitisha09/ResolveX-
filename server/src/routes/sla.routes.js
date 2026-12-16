import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import {
  fetchEscalationHistory,
  fetchOverdueIncidents,
  fetchSlaOverview,
  patchSlaPolicy,
  triggerManualSlaCheck,
} from '../controllers/sla.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  escalationHistoryQuerySchema,
  overdueIncidentsQuerySchema,
  slaOverviewQuerySchema,
  triggerSlaCheckSchema,
  updateSlaPolicySchema,
} from '../validators/slaAndAnalytics.validator.js';

const router = Router();

router.use(authenticate);
router.use(authorize(ROLES.DEPARTMENT_ADMIN));

router.get('/overview', validate(slaOverviewQuerySchema), fetchSlaOverview);
router.get('/overdue', validate(overdueIncidentsQuerySchema), fetchOverdueIncidents);
router.get('/escalations', validate(escalationHistoryQuerySchema), fetchEscalationHistory);
router.post('/check', validate(triggerSlaCheckSchema), triggerManualSlaCheck);
router.patch('/policies/:priorityLevel', validate(updateSlaPolicySchema), patchSlaPolicy);

export default router;
