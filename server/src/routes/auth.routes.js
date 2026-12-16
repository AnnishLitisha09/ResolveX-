import { Router } from 'express';
import { ROLES } from '../config/roles.js';
import {
  getMe,
  login,
  logout,
  register,
  setMyAvailability,
} from '../controllers/auth.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/security.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  loginSchema,
  registerSchema,
  updateAvailabilitySchema,
} from '../validators/auth.validator.js';

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), register);
router.post('/login', authRateLimiter, validate(loginSchema), login);
router.get('/me', authenticate, getMe);
router.post('/logout', authenticate, logout);
router.patch(
  '/me/availability',
  authenticate,
  authorize(ROLES.FIELD_WORKER),
  validate(updateAvailabilitySchema),
  setMyAvailability
);

export default router;
