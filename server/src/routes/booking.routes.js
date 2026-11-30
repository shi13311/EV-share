import { Router } from 'express';
import {
  createBookingHandler,
  getMyBookingsHandler,
  getBookingByIdHandler,
  cancelBookingHandler
} from '../controllers/booking.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import {
  validateCreateBooking,
  validateCancelBooking,
  validateQueryBookings
} from '../validators/booking.validator.js';

const router = Router();

// All booking routes require authentication
router.use(requireAuth);

/**
 * Driver Booking Endpoints
 */
// POST /api/bookings - Driver creates a new booking
router.post('/', requireRole('driver'), validateCreateBooking, createBookingHandler);

// GET /api/bookings/my - Driver retrieves their own bookings
router.get('/my', requireRole('driver'), validateQueryBookings, getMyBookingsHandler);

// GET /api/bookings/:id - Driver, Host, or Admin retrieves booking details
router.get('/:id', getBookingByIdHandler);

// PATCH /api/bookings/:id/cancel - Driver cancels their booking
router.patch('/:id/cancel', validateCancelBooking, cancelBookingHandler);

export default router;
