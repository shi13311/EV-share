import { Router } from 'express';
import {
  register,
  login,
  logout,
  getMe,
  forgotPassword,
  verifyOtp,
  resetPassword
} from '../controllers/auth.controller.js';
import {
  validateRegistration,
  validateLogin,
  validateForgotPassword,
  validateVerifyOtp,
  validateResetPassword
} from '../validators/auth.validator.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { authLimiter, passwordResetLimiter } from '../middleware/rateLimiter.middleware.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

// Public Authentication Endpoints (protected by strict rate limiter)
router.post('/register', authLimiter, validateRegistration, register);
router.post('/login', authLimiter, validateLogin, login);
router.post('/logout', logout); // Clears authentication cookie
router.post('/forgot-password', passwordResetLimiter, validateForgotPassword, forgotPassword);
router.post('/verify-otp', passwordResetLimiter, validateVerifyOtp, verifyOtp);
router.post('/reset-password', authLimiter, validateResetPassword, resetPassword);

// Protected User Profile Endpoint
router.get('/me', requireAuth, getMe);

// Verification & RBAC Demonstration Endpoints
router.get('/role-test/driver', requireAuth, requireRole('driver'), (req, res) => {
  sendSuccess(res, 200, 'Welcome to Driver-protected endpoint', { user: req.user });
});

router.get('/role-test/host', requireAuth, requireRole('host'), (req, res) => {
  sendSuccess(res, 200, 'Welcome to Host-protected endpoint', { user: req.user });
});

router.get('/role-test/admin', requireAuth, requireRole('admin'), (req, res) => {
  sendSuccess(res, 200, 'Welcome to Admin-protected endpoint', { user: req.user });
});

export default router;
