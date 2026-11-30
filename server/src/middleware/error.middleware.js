import { logger } from '../utils/logger.js';
import { config } from '../config/env.js';

/**
 * Centralized error handling middleware
 * Formats all application errors into a consistent response:
 * {
 *   "success": false,
 *   "message": "Error message"
 * }
 */
export const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || 'Internal Server Error';

  // In production, mask non-operational 500 server errors to prevent information leakage
  if (config.isProduction && statusCode === 500 && !err.isOperational) {
    message = 'An unexpected server error occurred. Please try again later.';
  }

  // Log structured error internally
  logger.error(`[${req.method}] ${req.originalUrl} - ${statusCode} - ${err.message || message}`);
  if (config.isDevelopment && err.stack) {
    logger.debug(err.stack);
  }

  const responsePayload = {
    success: false,
    message
  };

  // Optional operational validation error details in development only
  if (config.isDevelopment && err.details) {
    responsePayload.details = err.details;
  }

  res.status(statusCode).json(responsePayload);
};
