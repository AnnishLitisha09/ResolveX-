import { Router } from 'express';
import {
  getNotifications,
  getUnreadCount,
  markAllAsRead,
  markAsRead,
} from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from '../validators/assignment.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listNotificationsQuerySchema), getNotifications);
router.get('/unread-count', getUnreadCount);
router.patch('/read-all', markAllAsRead);
router.patch('/:id/read', validate(notificationIdParamSchema), markAsRead);

export default router;
