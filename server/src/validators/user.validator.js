import { AppError } from '../utils/appError.js';
import { normalizeMobile } from './auth.validator.js';

// Mobile pattern: permitted characters are optional leading '+', digits, and formatting symbols
const PERMITTED_MOBILE_PATTERN = /^\+?[\d\s\-().]+$/;

/**
 * Validation middleware for updating user profile
 */
export const validateUpdateProfile = (req, res, next) => {
  const { name, mobile, profileImage } = req.body;

  // Validate name if provided
  if (name !== undefined) {
    if (typeof name !== 'string' || name.trim().length < 2) {
      return next(new AppError('Full name must be at least 2 characters', 400));
    }
    if (name.trim().length > 100) {
      return next(new AppError('Full name cannot exceed 100 characters', 400));
    }
    req.body.name = name.trim();
  }

  // Validate mobile if provided
  if (mobile !== undefined) {
    if (typeof mobile !== 'string' || !mobile.trim()) {
      return next(new AppError('Please provide a valid mobile phone number (7-15 digits)', 400));
    }
    if (!PERMITTED_MOBILE_PATTERN.test(mobile.trim())) {
      return next(new AppError('Mobile number contains invalid characters. Use digits and standard formatting', 400));
    }
    const normalizedMobile = normalizeMobile(mobile);
    const digitsCount = normalizedMobile.replace(/\D/g, '').length;
    if (digitsCount < 7 || digitsCount > 15) {
      return next(new AppError('Please provide a valid mobile phone number (7-15 digits)', 400));
    }
    req.body.mobile = normalizedMobile;
  }

  // Validate profileImage if provided (URL or null)
  if (profileImage !== undefined && profileImage !== null) {
    if (typeof profileImage !== 'string' || profileImage.trim().length === 0) {
      req.body.profileImage = null;
    }
  }

  // Disallow modifying sensitive or read-only fields
  delete req.body.role;
  delete req.body.email;
  delete req.body.status;
  delete req.body.password;
  delete req.body._id;
  delete req.body.tokenVersion;

  next();
};
