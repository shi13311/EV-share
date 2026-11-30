import {
  createBooking,
  getDriverBookings,
  getBookingById,
  getHostBookings,
  cancelBooking
} from '../services/booking.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * POST /api/bookings
 * Driver creates a new charging slot booking
 */
export const createBookingHandler = async (req, res, next) => {
  try {
    const { chargerId, vehicleId, date, startTime, endTime, paymentMethod } = req.body;

    const booking = await createBooking({
      driverId: req.user._id,
      chargerId,
      vehicleId,
      date,
      startTime,
      endTime,
      paymentMethod
    });

    return sendSuccess(res, 201, 'Booking reserved successfully', { booking });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/bookings/my
 * Driver retrieves their own bookings with filters and pagination
 */
export const getMyBookingsHandler = async (req, res, next) => {
  try {
    const result = await getDriverBookings(req.user._id, req.query);
    return sendSuccess(res, 200, 'Driver bookings retrieved successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/bookings/:id
 * Retrieve details for a specific booking (Driver, Host, Admin)
 */
export const getBookingByIdHandler = async (req, res, next) => {
  try {
    const booking = await getBookingById(req.params.id, req.user._id, req.user.role);
    return sendSuccess(res, 200, 'Booking details retrieved successfully', { booking });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/bookings/:id/cancel
 * Cancel an active booking (Driver only within cutoff window)
 */
export const cancelBookingHandler = async (req, res, next) => {
  try {
    const { reason } = req.body || {};
    const booking = await cancelBooking(req.params.id, req.user._id, req.user.role, reason);
    return sendSuccess(res, 200, 'Booking cancelled successfully', { booking });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/host/bookings
 * Host retrieves bookings for chargers they own
 */
export const getHostBookingsHandler = async (req, res, next) => {
  try {
    const result = await getHostBookings(req.user._id, req.query);
    return sendSuccess(res, 200, 'Host bookings retrieved successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/host/bookings/:id
 * Host retrieves specific booking details for their charger
 */
export const getHostBookingByIdHandler = async (req, res, next) => {
  try {
    const booking = await getBookingById(req.params.id, req.user._id, 'host');
    return sendSuccess(res, 200, 'Host booking details retrieved successfully', { booking });
  } catch (error) {
    next(error);
  }
};
