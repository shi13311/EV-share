import { AppError } from '../utils/appError.js';

// Password complexity regex: min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;
// Standard email regex
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
// Mobile pattern: permitted characters are optional leading '+', digits, and formatting symbols (spaces, hyphens, parens, dots)
const PERMITTED_MOBILE_PATTERN = /^\+?[\d\s\-().]+$/;

export const SUPPORTED_CONNECTORS = ['TYPE_2', 'CCS2', 'CHAdeMO', 'GB_T', 'OTHER'];

/**
 * Case-resilient connector type normalizer
 */
export const normalizeConnector = (conn) => {
  if (!conn || typeof conn !== 'string') return null;
  const upper = conn.trim().toUpperCase();
  if (upper === 'CHADEMO') return 'CHAdeMO';
  if (upper === 'TYPE_2') return 'TYPE_2';
  if (upper === 'CCS2') return 'CCS2';
  if (upper === 'GB_T' || upper === 'GBT') return 'GB_T';
  if (upper === 'OTHER') return 'OTHER';
  return null;
};

/**
 * Canonical mobile number normalization:
 * Preserves leading '+' for international numbers, strips formatting characters (whitespace, hyphens, parens, dots).
 */
export const normalizeMobile = (mobile) => {
  if (!mobile || typeof mobile !== 'string') return '';
  const trimmed = mobile.trim();
  const hasLeadingPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');
  return hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;
};

/**
 * Validator middleware for user registration
 */
export const validateRegistration = (req, res, next) => {
  const { name, email, mobile, password, confirmPassword, role } = req.body;

  // Name validation
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return next(new AppError('Full name is required and must be at least 2 characters', 400));
  }
  if (name.trim().length > 100) {
    return next(new AppError('Full name cannot exceed 100 characters', 400));
  }

  // Email validation
  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return next(new AppError('A valid email address is required', 400));
  }

  // Mobile validation & canonical normalization
  if (!mobile || typeof mobile !== 'string' || !mobile.trim()) {
    return next(new AppError('A valid mobile number is required (7-15 digits)', 400));
  }
  if (!PERMITTED_MOBILE_PATTERN.test(mobile.trim())) {
    return next(new AppError('Mobile number contains invalid characters. Use digits and standard formatting', 400));
  }
  const normalizedMobile = normalizeMobile(mobile);
  const digitsCount = normalizedMobile.replace(/\D/g, '').length;
  if (digitsCount < 7 || digitsCount > 15) {
    return next(new AppError('A valid mobile number must contain between 7 and 15 digits', 400));
  }

  // Role validation: CRITICAL - ADMIN CANNOT BE REGISTERED PUBLICLY
  if (role && (role.toLowerCase() === 'admin')) {
    return next(new AppError('Admin registration is not allowed through the public portal', 403));
  }

  const normalizedRole = role ? role.toLowerCase().trim() : 'driver';
  if (!['driver', 'host'].includes(normalizedRole)) {
    return next(new AppError('Invalid account type. Please select Driver or Host', 400));
  }

  // Role-specific validation
  if (normalizedRole === 'driver') {
    const { vehicleName, connectorType } = req.body;

    if (!vehicleName || typeof vehicleName !== 'string' || !vehicleName.trim()) {
      return next(new AppError('Vehicle name is required for Driver registration (e.g. Tata Nexon EV)', 400));
    }

    if (!connectorType || typeof connectorType !== 'string' || !connectorType.trim()) {
      return next(new AppError('Charging connector type is required for Driver registration', 400));
    }

    const normalizedConn = normalizeConnector(connectorType);
    if (!normalizedConn) {
      return next(
        new AppError(
          `Invalid connector type '${connectorType}'. Allowed: ${SUPPORTED_CONNECTORS.join(', ')}`,
          400
        )
      );
    }

    req.body.vehicleName = vehicleName.trim();
    req.body.connectorType = normalizedConn;
  } else if (normalizedRole === 'host') {
    const { chargerLocation, availableConnectors } = req.body;

    if (!chargerLocation || typeof chargerLocation !== 'string' || !chargerLocation.trim()) {
      return next(new AppError('Charger location is required for Host registration (city or area)', 400));
    }

    if (!Array.isArray(availableConnectors) || availableConnectors.length === 0) {
      return next(
        new AppError(
          'Please select at least one supported connector type that your charging facility offers',
          400
        )
      );
    }

    const validatedConnectors = [];
    for (const c of availableConnectors) {
      const normalizedConn = normalizeConnector(c);
      if (!normalizedConn) {
        return next(
          new AppError(
            `Invalid connector type '${c}' in availableConnectors. Allowed: ${SUPPORTED_CONNECTORS.join(', ')}`,
            400
          )
        );
      }
      if (!validatedConnectors.includes(normalizedConn)) {
        validatedConnectors.push(normalizedConn);
      }
    }

    if (validatedConnectors.length === 0) {
      return next(
        new AppError(
          'At least one valid supported connector type must be selected for Host registration',
          400
        )
      );
    }

    req.body.chargerLocation = chargerLocation.trim();
    req.body.availableConnectors = validatedConnectors;
  }

  // Password validation
  if (!password || typeof password !== 'string') {
    return next(new AppError('Password is required', 400));
  }
  if (!PASSWORD_REGEX.test(password)) {
    return next(
      new AppError(
        'Password must be at least 8 characters long and include at least one uppercase letter, one lowercase letter, one number, and one special character',
        400
      )
    );
  }

  // Confirm password validation
  if (password !== confirmPassword) {
    return next(new AppError('Passwords do not match', 400));
  }

  // Sanitize validated inputs onto request body
  req.body.name = name.trim();
  req.body.email = email.toLowerCase().trim();
  req.body.mobile = normalizedMobile;
  req.body.role = normalizedRole;

  next();
};

/**
 * Validator middleware for user login
 */
export const validateLogin = (req, res, next) => {
  const { email, password } = req.body;

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return next(new AppError('A valid email address is required', 400));
  }

  if (!password || typeof password !== 'string' || !password.trim()) {
    return next(new AppError('Password is required', 400));
  }

  req.body.email = email.toLowerCase().trim();
  next();
};

/**
 * Validator middleware for requesting a password reset link
 */
export const validateForgotPassword = (req, res, next) => {
  const { email } = req.body;

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return next(new AppError('A valid email address is required', 400));
  }

  req.body.email = email.toLowerCase().trim();
  next();
};

/**
 * Validator middleware for verifying password reset OTP
 */
export const validateVerifyOtp = (req, res, next) => {
  const { email, otp } = req.body;

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return next(new AppError('A valid email address is required', 400));
  }

  if (!otp || typeof otp !== 'string' || !/^\d{6}$/.test(otp.trim())) {
    return next(new AppError('A valid 6-digit verification code is required', 400));
  }

  req.body.email = email.toLowerCase().trim();
  req.body.otp = otp.trim();
  next();
};

/**
 * Validator middleware for resetting password with token or verified reset ticket
 */
export const validateResetPassword = (req, res, next) => {
  const { token, resetTicket, password, confirmPassword } = req.body;
  const authToken = (resetTicket || token || '').trim();

  if (!authToken || typeof authToken !== 'string') {
    return next(new AppError('Password reset token is required', 400));
  }

  if (!password || typeof password !== 'string') {
    return next(new AppError('New password is required', 400));
  }

  if (!PASSWORD_REGEX.test(password)) {
    return next(
      new AppError(
        'Password must be at least 8 characters long and include at least one uppercase letter, one lowercase letter, one number, and one special character',
        400
      )
    );
  }

  if (password !== confirmPassword) {
    return next(new AppError('Passwords do not match', 400));
  }

  req.body.token = authToken;
  req.body.resetTicket = authToken;
  next();
};
