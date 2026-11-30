import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

/**
 * Sign a new JWT containing minimal user identity (user id and role)
 */
export const generateToken = (user) => {
  const payload = {
    id: user._id.toString(),
    role: user.role,
    tokenVersion: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0
  };

  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn
  });
};

/**
 * Verify and decode an existing JWT token
 */
export const verifyToken = (token) => {
  return jwt.verify(token, config.jwtSecret);
};

/**
 * Attach HttpOnly authentication cookie to Express response
 */
export const setTokenCookie = (res, token) => {
  res.cookie(config.cookieName, token, {
    httpOnly: true, // Prevents client-side JavaScript access (XSS defense)
    secure: config.isProduction, // HTTPS only in production
    sameSite: config.isProduction ? 'none' : 'lax', // CSRF mitigation
    maxAge: config.cookieMaxAge,
    path: '/'
  });
};

/**
 * Clear HttpOnly authentication cookie upon logout
 */
export const clearTokenCookie = (res) => {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'none' : 'lax',
    path: '/'
  });
};
