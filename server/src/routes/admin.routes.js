import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { adminLimiter } from '../middleware/rateLimiter.middleware.js';
import {
  validateAdminPaginationQuery,
  validateSuspendUser,
  validateRejectCharger,
  validateUnlistCharger,
  validateAdminCancelBooking,
  validateAdminRefund,
  validateModerateReview,
  validateResolveReport,
  validateBroadcastNotification
} from '../validators/admin.validator.js';
import {
  getMetrics,
  getUsers,
  getUserDetails,
  suspendUser,
  reactivateUser,
  getChargers,
  getChargerDetails,
  approveCharger,
  rejectCharger,
  unlistCharger,
  listCharger,
  getBookings,
  getBookingDetails,
  cancelBooking,
  getPayments,
  getPaymentDetails,
  refundPayment,
  getReviews,
  moderateReview,
  getReports,
  resolveReport,
  dismissReport,
  getAuditLogs,
  broadcastNotification
} from '../controllers/admin.controller.js';

const router = Router();

// Strict RBAC: All Admin endpoints require authenticated session and 'admin' role
router.use(requireAuth, requireRole('admin'), adminLimiter);

// 1. Dashboard Metrics
router.get('/metrics', getMetrics);

// 2. User Management
router.get('/users', validateAdminPaginationQuery, getUsers);
router.get('/users/:id', getUserDetails);
router.patch('/users/:id/suspend', validateSuspendUser, suspendUser);
router.patch('/users/:id/reactivate', reactivateUser);

// 3. Charger Management & Moderation
router.get('/chargers', validateAdminPaginationQuery, getChargers);
router.get('/chargers/:id', getChargerDetails);
router.patch('/chargers/:id/approve', approveCharger);
router.patch('/chargers/:id/reject', validateRejectCharger, rejectCharger);
router.patch('/chargers/:id/unlist', validateUnlistCharger, unlistCharger);
router.patch('/chargers/:id/list', listCharger);

// 4. Bookings Management
router.get('/bookings', validateAdminPaginationQuery, getBookings);
router.get('/bookings/:id', getBookingDetails);
router.patch('/bookings/:id/cancel', validateAdminCancelBooking, cancelBooking);

// 5. Payments & Refunds
router.get('/payments', validateAdminPaginationQuery, getPayments);
router.get('/payments/:id', getPaymentDetails);
router.post('/payments/:id/refund', validateAdminRefund, refundPayment);

// 6. Reviews & Reports Moderation
router.get('/reviews', validateAdminPaginationQuery, getReviews);
router.patch('/reviews/:id/moderate', validateModerateReview, moderateReview);
router.get('/reports', validateAdminPaginationQuery, getReports);
router.patch('/reports/:id/resolve', validateResolveReport, resolveReport);
router.patch('/reports/:id/dismiss', dismissReport);

// 7. Audit Logs
router.get('/audit-logs', validateAdminPaginationQuery, getAuditLogs);

// 8. Broadcast In-App Notifications
router.post('/broadcast', validateBroadcastNotification, broadcastNotification);

export default router;
