/**
 * Standardized API response format helpers
 */

export const sendSuccess = (res, statusCode = 200, message = 'Success', data = null) => {
  const payload = {
    success: true,
    message
  };

  if (data !== null) {
    payload.data = data;
  }

  return res.status(statusCode).json(payload);
};

export const sendError = (res, statusCode = 500, message = 'An error occurred', details = null) => {
  const payload = {
    success: false,
    message
  };

  if (details && process.env.NODE_ENV === 'development') {
    payload.details = details;
  }

  return res.status(statusCode).json(payload);
};
