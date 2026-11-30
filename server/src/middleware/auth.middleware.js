import { verifyToken } from '../utils/token.js';
import { User } from '../models/user.model.js';
import { AppError } from '../utils/appError.js';
import { config } from '../config/env.js';

/**
 * Authentication Middleware:
 * Verifies JWT token from HttpOnly cookie or Authorization header,
 * loads user account, checks suspension status, and attaches user to req.
 */
export const requireAuth = async (req, res, next) => {
  try {
    let token = null;

    // 1. Check HttpOnly cookie first (secure web browser client)
    if (req.cookies && req.cookies[config.cookieName]) {
      token = req.cookies[config.cookieName];
    }
    // 2. Fallback to Authorization: Bearer <token> header (API tools / mobile)
    else if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer ')
    ) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return next(new AppError('Authentication required. Please sign in.', 401));
    }

    // 3. Verify JWT signature and expiration
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return next(new AppError('Session expired. Please sign in again.', 401));
      }
      return next(new AppError('Invalid authentication token', 401));
    }

    // 4. Load user from database to ensure fresh state and permissions
    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError('User account associated with this session no longer exists', 401));
    }

    // 5. Check if user account is suspended
    if (user.status === 'suspended') {
      return next(new AppError('Your account has been suspended. Please contact support.', 403));
    }

    // 6. Invalidate sessions issued prior to password reset (token revocation check)
    const currentTokenVersion = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
    const incomingTokenVersion = typeof decoded.tokenVersion === 'number' ? decoded.tokenVersion : 0;
    if (incomingTokenVersion !== currentTokenVersion) {
      return next(new AppError('Session invalidated due to password change. Please sign in again.', 401));
    }

    // 7. Attach authenticated user to request context
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Role-Based Access Control (RBAC) Middleware:
 * Verifies the authenticated user possesses one of the allowed roles.
 *
 * @param  {...string} allowedRoles - Allowed roles (e.g. 'admin', 'host', 'driver')
 */
export const requireRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('Access forbidden: insufficient permissions for this resource', 403)
      );
    }

    next();
  };
};

/**
 * Convenience single role middleware
 */
export const requireRole = (...roles) => requireRoles(...roles);
