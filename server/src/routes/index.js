import { Router } from 'express';
import adminRoutes from './admin.routes.js';
import analyticsRoutes from './analytics.routes.js';
import assignmentRoutes from './assignment.routes.js';
import authRoutes from './auth.routes.js';
import healthRoutes from './health.routes.js';
import incidentRoutes from './incident.routes.js';
import intelligenceRoutes from './intelligence.routes.js';
import notificationRoutes from './notification.routes.js';
import slaRoutes from './sla.routes.js';

const apiRouter = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/incidents', incidentRoutes);
apiRouter.use('/intelligence', intelligenceRoutes);
apiRouter.use('/assignments', assignmentRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/sla', slaRoutes);
apiRouter.use('/analytics', analyticsRoutes);

export default apiRouter;
