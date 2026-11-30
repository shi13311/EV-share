import { Router } from 'express';
import {
  getHostProfile,
  updateHostProfile,
  getHostDashboard,
  getMyChargers,
  getMyChargerById,
  createCharger,
  updateCharger,
  updateChargerStatus,
  deleteCharger
} from '../controllers/host.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateUpdateProfile } from '../validators/user.validator.js';
import {
  validateCreateCharger,
  validateUpdateCharger,
  validateUpdateStatus
} from '../validators/charger.validator.js';
import {
  getHostScheduleHandler,
  updateHostScheduleHandler,
  getHostExceptionsHandler,
  upsertHostExceptionHandler,
  deleteHostExceptionHandler
} from '../controllers/availability.controller.js';
import {
  validateUpdateSchedule,
  validateUpsertException
} from '../validators/availability.validator.js';
import {
  getHostBookingsHandler,
  getHostBookingByIdHandler
} from '../controllers/booking.controller.js';
import { getHostReviewsHandler } from '../controllers/review.controller.js';

const router = Router();

// CRITICAL ROLE RULE:
// Only authenticated users with role = 'host' can create or manage charger listings or host profile
router.use(requireAuth, requireRole('host'));

// Host Profile endpoints
router.get('/profile', getHostProfile);
router.patch('/profile', validateUpdateProfile, updateHostProfile);

// Host Dashboard summary metrics
router.get('/dashboard/summary', getHostDashboard);

// Host Charger listing management endpoints
router.get('/chargers', getMyChargers);
router.get('/chargers/:id', getMyChargerById);
router.post('/chargers', validateCreateCharger, createCharger);
router.patch('/chargers/:id', validateUpdateCharger, updateCharger);
router.patch('/chargers/:id/status', validateUpdateStatus, updateChargerStatus);
router.delete('/chargers/:id', deleteCharger);

// Host Charger Availability Management endpoints (Module 6)
router.get('/chargers/:id/availability', getHostScheduleHandler);
router.patch('/chargers/:id/availability', validateUpdateSchedule, updateHostScheduleHandler);
router.get('/chargers/:id/availability/exceptions', getHostExceptionsHandler);
router.post('/chargers/:id/availability/exceptions', validateUpsertException, upsertHostExceptionHandler);
router.delete('/chargers/:id/availability/exceptions/:exceptionId', deleteHostExceptionHandler);

// Host Bookings Management endpoints (Module 7)
router.get('/bookings', getHostBookingsHandler);
router.get('/bookings/:id', getHostBookingByIdHandler);

// Host Reviews Management endpoint (Module 9)
router.get('/reviews', getHostReviewsHandler);

export default router;
