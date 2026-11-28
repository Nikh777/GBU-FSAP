import { Router } from 'express';
import {
  registerFaculty,
  login,
  verifyCode,
  resendCode,
  forgotPassword,
  verifyResetCode,
  resetPassword,
  getMe,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/register', authLimiter, registerFaculty);
router.post('/login', authLimiter, login);
router.post('/verify-code', authLimiter, verifyCode);
router.post('/resend-code', authLimiter, resendCode);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/verify-reset-code', authLimiter, verifyResetCode);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/me', requireAuth, getMe);

export default router;
