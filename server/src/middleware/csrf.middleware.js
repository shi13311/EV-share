import { config } from '../config/env.js';
import { ForbiddenError } from '../utils/appError.js';

/**
 * Cross-Site Request Forgery (CSRF) & Origin Defense Middleware
 *
 * Enforces strict origin checking for state-changing HTTP methods
 * (POST, PATCH, PUT, DELETE) when requests are sent with browser credentials.
 * Webhook endpoints that use independent HMAC signatures are explicitly exempted.
 */

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

export const csrfOriginProtection = (req, res, next) => {
  // Safe read-only methods don't modify state
  if (SAFE_METHODS.includes(req.method)) {
    return next();
  }

  // Exempt external provider webhooks which authenticate via HMAC signature rather than session cookies
  if (req.originalUrl.includes('/payments/webhook')) {
    return next();
  }

  // Check if session cookie is present (state-changing request authenticated via cookie)
  const hasAuthCookie = req.cookies && req.cookies[config.cookieName];
  if (!hasAuthCookie) {
    // Non-cookie requests (e.g. Bearer token in Authorization header) are inherently immune to browser CSRF
    return next();
  }

  const origin = req.headers['origin'] || null;
  const referer = req.headers['referer'] || null;

  // Allowed origins list (strictly normalized)
  const configuredOrigins = [config.clientUrl];
  if (config.isDevelopment || config.isTest) {
    configuredOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000', 'http://127.0.0.1:3000');
  }

  const allowedOriginsSet = new Set(
    configuredOrigins
      .filter(Boolean)
      .map((url) => url.trim().replace(/\/+$/, ''))
  );

  // If browser provided an Origin header, it must strictly match an allowed origin
  if (origin) {
    const normalizedOrigin = origin.trim().replace(/\/+$/, '');
    if (!allowedOriginsSet.has(normalizedOrigin)) {
      return next(new ForbiddenError(`CSRF Blocked: Invalid request origin [${origin}]`));
    }
  } else if (referer) {
    try {
      const refererOrigin = new URL(referer).origin.replace(/\/+$/, '');
      if (!allowedOriginsSet.has(refererOrigin)) {
        return next(new ForbiddenError(`CSRF Blocked: Invalid request referer [${referer}]`));
      }
    } catch {
      return next(new ForbiddenError(`CSRF Blocked: Malformed referer header`));
    }
  }

  next();
};

export default csrfOriginProtection;
