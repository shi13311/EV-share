import { Router } from 'express';
import {
  createOrderHandler,
  verifyPaymentHandler,
  webhookHandler,
  getMyPaymentsHandler,
  getPaymentByIdHandler,
  refundHandler,
  reconcileHandler,
  getPaymentConfigHandler
} from '../controllers/payment.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { paymentLimiter } from '../middleware/rateLimiter.middleware.js';
import {
  validateCreateOrder,
  validateVerifyPayment,
  validateRefund
} from '../validators/payment.validator.js';

const router = Router();

/**
 * Public Endpoints (No JWT authentication)
 */
// POST /api/payments/webhook (verified cryptographically via HMAC-SHA256 signature)
router.post('/webhook', webhookHandler);

// GET /api/payments/config - Get payment gateway status & supported methods
router.get('/config', getPaymentConfigHandler);

/**
 * Authenticated Payment Endpoints
 */
router.use(requireAuth);

// POST /api/payments/create-order - Driver creates payment order
router.post('/create-order', requireRole('driver'), paymentLimiter, validateCreateOrder, createOrderHandler);

// POST /api/payments/verify - Driver verifies payment signature
router.post('/verify', requireRole('driver'), paymentLimiter, validateVerifyPayment, verifyPaymentHandler);

// GET /api/payments/my - Driver retrieves their payment transaction history
router.get('/my', requireRole('driver'), getMyPaymentsHandler);

// GET /api/payments/:id - Driver, Host, or Admin views payment details
router.get('/:id', getPaymentByIdHandler);

// POST /api/payments/:id/refund - Admin or Host initiates full or partial refund
router.post('/:id/refund', requireRole('admin', 'host'), paymentLimiter, validateRefund, refundHandler);

// POST /api/payments/:id/reconcile - Admin reconciles payment status with provider
router.post('/:id/reconcile', requireRole('admin'), reconcileHandler);

export default router;
