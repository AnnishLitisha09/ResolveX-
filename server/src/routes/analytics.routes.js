import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import {
  fetchAnalyticsOverview,
  fetchAnalyticsTrends,
} from '../controllers/analytics.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  analyticsOverviewQuerySchema,
  analyticsTrendsQuerySchema,
} from '../validators/slaAndAnalytics.validator.js';

const router = Router();

router.use(authenticate);
router.use(authorize(ROLES.DEPARTMENT_ADMIN));

router.get('/overview', validate(analyticsOverviewQuerySchema), fetchAnalyticsOverview);
router.get('/trends', validate(analyticsTrendsQuerySchema), fetchAnalyticsTrends);

export default router;
