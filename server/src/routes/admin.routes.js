import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import { getUsers, provisionFieldWorker } from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createFieldWorkerSchema, listUsersQuerySchema } from '../validators/admin.validator.js';

const router = Router();

router.use(authenticate, authorize(ROLES.DEPARTMENT_ADMIN));

router.get('/users', validate(listUsersQuerySchema), getUsers);
router.post('/field-workers', validate(createFieldWorkerSchema), provisionFieldWorker);

export default router;
