import mongoose from 'mongoose';
import { AppError } from '../utils/appError.js';
import { BOOKING_STATUSES } from '../models/booking.model.js';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Validate booking creation request
 */
export const validateCreateBooking = (req, res, next) => {
  const { chargerId, vehicleId, date, startTime, endTime } = req.body;

  // Disallow forbidden injected fields
  const forbiddenFields = ['driverId', 'driver', 'hostId', 'host', 'price', 'pricingSnapshot', 'role', 'status'];
  for (const field of forbiddenFields) {
    if (req.body[field] !== undefined) {
      return next(new AppError(`Field '${field}' is managed by the server and cannot be supplied in the request`, 400));
    }
  }

  // Validate chargerId
  if (!chargerId) {
    return next(new AppError('Charger ID is required', 400));
  }
  if (!mongoose.Types.ObjectId.isValid(chargerId)) {
    return next(new AppError('Invalid Charger ID format', 400));
  }

  // Validate vehicleId
  if (!vehicleId) {
    return next(new AppError('Please add a vehicle before making a booking.', 400));
  }
  if (!mongoose.Types.ObjectId.isValid(vehicleId)) {
    return next(new AppError('Invalid Vehicle ID format', 400));
  }

  // Validate date
  if (!date || typeof date !== 'string') {
    return next(new AppError('Booking date is required (YYYY-MM-DD)', 400));
  }
  if (!DATE_REGEX.test(date)) {
    return next(new AppError('Invalid date format. Expected YYYY-MM-DD', 400));
  }

  // Verify date is valid calendar date
  const [year, month, day] = date.split('-').map(Number);
  const dateObj = new Date(year, month - 1, day);
  if (
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== month - 1 ||
    dateObj.getDate() !== day
  ) {
    return next(new AppError('Invalid calendar date', 400));
  }

  // Validate startTime and endTime
  if (!startTime || typeof startTime !== 'string') {
    return next(new AppError('Start time is required (HH:mm)', 400));
  }
  if (!TIME_REGEX.test(startTime)) {
    return next(new AppError('Invalid start time format. Expected 24-hour HH:mm', 400));
  }

  if (!endTime || typeof endTime !== 'string') {
    return next(new AppError('End time is required (HH:mm)', 400));
  }
  if (!TIME_REGEX.test(endTime)) {
    return next(new AppError('Invalid end time format. Expected 24-hour HH:mm', 400));
  }

  const [startH, startM] = startTime.split(':').map(Number);
  const [endH, endM] = endTime.split(':').map(Number);
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (endMinutes <= startMinutes) {
    return next(new AppError('End time must be strictly after start time', 400));
  }

  const duration = endMinutes - startMinutes;
  if (duration > 1440) {
    return next(new AppError('Charging session duration cannot exceed 24 hours (1440 minutes)', 400));
  }

  next();
};

/**
 * Validate booking cancellation request
 */
export const validateCancelBooking = (req, res, next) => {
  const { reason } = req.body;

  if (reason !== undefined) {
    if (typeof reason !== 'string') {
      return next(new AppError('Cancellation reason must be a string', 400));
    }
    if (reason.length > 500) {
      return next(new AppError('Cancellation reason cannot exceed 500 characters', 400));
    }
  }

  next();
};

/**
 * Validate booking queries (pagination and filters)
 */
export const validateQueryBookings = (req, res, next) => {
  const { page, limit, status } = req.query;

  if (page !== undefined) {
    const pageNum = parseInt(page, 10);
    if (isNaN(pageNum) || pageNum < 1) {
      return next(new AppError('Page must be a positive integer >= 1', 400));
    }
  }

  if (limit !== undefined) {
    const limitNum = parseInt(limit, 10);
    if (isNaN(limitNum) || limitNum < 1 || limitNum > 50) {
      return next(new AppError('Limit must be between 1 and 50', 400));
    }
  }

  if (status !== undefined) {
    const upperStatus = status.toUpperCase();
    if (!BOOKING_STATUSES.includes(upperStatus)) {
      return next(new AppError(`Invalid status filter. Allowed: ${BOOKING_STATUSES.join(', ')}`, 400));
    }
  }

  next();
};
