import {
  registerUser,
  loginUser,
  getCurrentUser,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPasswordWithToken
} from '../services/auth.service.js';
import { setTokenCookie, clearTokenCookie } from '../utils/token.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Handle user registration (EV Driver or Charger Host)
 */
export const register = async (req, res, next) => {
  try {
    const { user, token } = await registerUser(req.body);

    // Set secure HttpOnly cookie
    setTokenCookie(res, token);

    return sendSuccess(res, 201, 'Account registered successfully', {
      user,
      token
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handle user login (Driver, Host, or Admin)
 */
export const login = async (req, res, next) => {
  try {
    const { user, token } = await loginUser(req.body);

    // Set secure HttpOnly cookie
    setTokenCookie(res, token);

    return sendSuccess(res, 200, 'Signed in successfully', {
      user,
      token
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handle user logout and session invalidation
 */
export const logout = async (req, res, next) => {
  try {
    // Clear secure HttpOnly cookie
    clearTokenCookie(res);

    return sendSuccess(res, 200, 'Signed out successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Retrieve current authenticated user profile
 */
export const getMe = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req.user._id);
    return sendSuccess(res, 200, 'Profile retrieved successfully', {
      user
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handle password reset request
 */
export const forgotPassword = async (req, res, next) => {
  try {
    const result = await requestPasswordReset(req.body.email);
    return sendSuccess(res, 200, result.message);
  } catch (error) {
    next(error);
  }
};

/**
 * Handle OTP verification
 */
export const verifyOtp = async (req, res, next) => {
  try {
    const result = await verifyPasswordResetOtp(req.body);
    return sendSuccess(res, 200, result.message, {
      resetTicket: result.resetTicket
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handle password reset confirmation with token
 */
export const resetPassword = async (req, res, next) => {
  try {
    const result = await resetPasswordWithToken(req.body);
    return sendSuccess(res, 200, result.message);
  } catch (error) {
    next(error);
  }
};
