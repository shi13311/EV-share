import mongoose from 'mongoose';
import { BadRequestError } from '../utils/appError.js';

/**
 * Validate pagination and query parameters for notification retrieval
 */
export const validateNotificationQuery = (req, res, next) => {
  const { page, limit } = req.query;

  if (page !== undefined) {
    const pageNum = Number(page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      return next(new BadRequestError('Page must be a positive integer greater than 0'));
    }
  }

  if (limit !== undefined) {
    const limitNum = Number(limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 50) {
      return next(new BadRequestError('Limit must be an integer between 1 and 50'));
    }
  }

  next();
};

/**
 * Validate notification MongoDB ObjectId parameter
 */
export const validateNotificationId = (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new BadRequestError('Invalid notification ID format'));
  }
  next();
};
