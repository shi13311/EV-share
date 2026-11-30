import mongoose from 'mongoose';
import { AppError } from '../utils/appError.js';
import { REPORT_REASONS } from '../models/reviewReport.model.js';

/**
 * Validate review creation request
 */
export const validateCreateReview = (req, res, next) => {
  const { bookingId, rating, title, comment } = req.body;

  // Disallow forbidden injected fields
  const forbiddenFields = [
    'driverId',
    'driver',
    'hostId',
    'host',
    'chargerId',
    'charger',
    'status',
    'reported',
    'reportCount',
    'hostReply'
  ];
  for (const field of forbiddenFields) {
    if (req.body[field] !== undefined) {
      return next(
        new AppError(`Field '${field}' is managed by the server and cannot be supplied in the request`, 400)
      );
    }
  }

  // Validate bookingId
  if (!bookingId) {
    return next(new AppError('Booking ID is required to create a review', 400));
  }
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    return next(new AppError('Invalid Booking ID format', 400));
  }

  // Validate rating
  if (rating === undefined || rating === null) {
    return next(new AppError('Rating is required', 400));
  }
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    return next(new AppError('Rating must be an integer between 1 and 5', 400));
  }

  // Validate comment
  if (!comment || typeof comment !== 'string' || !comment.trim()) {
    return next(new AppError('Review comment is required', 400));
  }
  if (comment.trim().length > 1000) {
    return next(new AppError('Review comment cannot exceed 1000 characters', 400));
  }

  // Validate title (optional)
  if (title !== undefined) {
    if (typeof title !== 'string') {
      return next(new AppError('Review title must be a string', 400));
    }
    if (title.trim().length > 100) {
      return next(new AppError('Review title cannot exceed 100 characters', 400));
    }
  }

  next();
};

/**
 * Validate review update request
 */
export const validateUpdateReview = (req, res, next) => {
  const { rating, title, comment } = req.body;

  // Disallow immutable fields
  const forbiddenFields = [
    'bookingId',
    'booking',
    'driverId',
    'driver',
    'hostId',
    'host',
    'chargerId',
    'charger',
    'status',
    'reported',
    'reportCount',
    'hostReply'
  ];
  for (const field of forbiddenFields) {
    if (req.body[field] !== undefined) {
      return next(
        new AppError(`Field '${field}' cannot be modified in review update`, 400)
      );
    }
  }

  if (rating !== undefined) {
    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return next(new AppError('Rating must be an integer between 1 and 5', 400));
    }
  }

  if (comment !== undefined) {
    if (typeof comment !== 'string' || !comment.trim()) {
      return next(new AppError('Review comment cannot be empty', 400));
    }
    if (comment.trim().length > 1000) {
      return next(new AppError('Review comment cannot exceed 1000 characters', 400));
    }
  }

  if (title !== undefined) {
    if (typeof title !== 'string') {
      return next(new AppError('Review title must be a string', 400));
    }
    if (title.trim().length > 100) {
      return next(new AppError('Review title cannot exceed 100 characters', 400));
    }
  }

  next();
};

/**
 * Validate Host reply request
 */
export const validateHostReply = (req, res, next) => {
  const { reply } = req.body;

  if (!reply || typeof reply !== 'string' || !reply.trim()) {
    return next(new AppError('Host reply content is required', 400));
  }
  if (reply.trim().length > 500) {
    return next(new AppError('Host reply cannot exceed 500 characters', 400));
  }

  next();
};

/**
 * Validate report submission request
 */
export const validateReportReview = (req, res, next) => {
  const { reason, description } = req.body;

  if (!reason || typeof reason !== 'string') {
    return next(new AppError('Report reason is required', 400));
  }
  if (!REPORT_REASONS.includes(reason.toUpperCase())) {
    return next(
      new AppError(`Invalid report reason. Allowed: ${REPORT_REASONS.join(', ')}`, 400)
    );
  }

  if (description !== undefined) {
    if (typeof description !== 'string') {
      return next(new AppError('Report description must be a string', 400));
    }
    if (description.trim().length > 500) {
      return next(new AppError('Report description cannot exceed 500 characters', 400));
    }
  }

  next();
};

export default {
  validateCreateReview,
  validateUpdateReview,
  validateHostReply,
  validateReportReview
};
