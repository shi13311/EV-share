import { AppError } from '../utils/appError.js';

/**
 * 404 handler for routes that do not match any defined endpoint
 */
export const notFoundHandler = (req, res, next) => {
  const error = new AppError(`Resource not found: ${req.method} ${req.originalUrl}`, 404);
  next(error);
};
