import crypto from 'crypto';
import { User } from '../models/user.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { AppError } from '../utils/appError.js';
import { generateToken } from '../utils/token.js';
import { config } from '../config/env.js';
import { sendPasswordResetEmail, sendPasswordResetOtpEmail } from './email.service.js';
import { normalizeMobile } from '../validators/auth.validator.js';
import { logger } from '../utils/logger.js';

/**
 * Register a new Driver or Host
 */
export const registerUser = async ({
  name,
  email,
  mobile,
  password,
  role,
  vehicleName,
  connectorType,
  make,
  model,
  registrationNumber,
  batteryCapacity,
  chargerLocation,
  availableConnectors
}) => {
  // Check for email collision
  const existingEmail = await User.findOne({ email });
  if (existingEmail) {
    throw new AppError('An account with this email address already exists', 409);
  }

  // Normalize mobile number to canonical format
  const canonicalMobile = normalizeMobile(mobile);

  // Check for mobile collision using canonical representation
  const existingMobile = await User.findOne({ mobile: canonicalMobile });
  if (existingMobile) {
    throw new AppError('An account with this mobile number already exists', 409);
  }

  // Explicit safety check: Enforce public registration cannot create Admin
  const safeRole = role === 'host' ? 'host' : 'driver';

  const user = await User.create({
    name,
    email,
    mobile: canonicalMobile,
    password,
    role: safeRole,
    status: 'active',
    hostLocation: safeRole === 'host' ? chargerLocation || null : null,
    hostConnectors: safeRole === 'host' && Array.isArray(availableConnectors) ? availableConnectors : []
  });

  // If registering as Driver and vehicle information was supplied, automatically create their primary vehicle
  if (safeRole === 'driver' && (vehicleName || make)) {
    try {
      const rawName = (vehicleName || '').trim();
      const parts = rawName.split(' ');
      const vehMake = make || parts[0] || 'EV';
      const vehModel = model || (parts.length > 1 ? parts.slice(1).join(' ') : 'Electric');
      const regNum = registrationNumber || `EV-${Math.floor(1000 + Math.random() * 9000)}`;
      const capacity = batteryCapacity && !isNaN(Number(batteryCapacity)) ? Number(batteryCapacity) : 50;
      const conn = connectorType || 'CCS2';

      await Vehicle.create({
        user: user._id,
        make: vehMake,
        model: vehModel,
        registrationNumber: regNum,
        batteryCapacity: capacity,
        connectorType: conn,
        isPrimary: true,
        chargingType: ['CCS2', 'CHAdeMO', 'GB_T'].includes(conn) ? 'DC' : 'AC'
      });
    } catch (vehErr) {
      logger.warn(`Could not auto-create vehicle during driver registration: ${vehErr.message}`);
    }
  }

  const token = generateToken(user);
  return { user, token };
};

/**
 * Authenticate existing user with email and password
 */
export const loginUser = async ({ email, password }) => {
  // Query user including password hash explicitly
  const user = await User.findOne({ email }).select('+password');

  // Generic message prevents username harvesting
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  // Check account suspension status before password comparison
  if (user.status === 'suspended') {
    throw new AppError('Your account has been suspended. Please contact support.', 403);
  }

  // Verify password hash
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = generateToken(user);
  return { user, token };
};

/**
 * Fetch fresh user details for authenticated user
 */
export const getCurrentUser = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User profile not found', 404);
  }
  if (user.status === 'suspended') {
    throw new AppError('Your account has been suspended. Please contact support.', 403);
  }
  return user;
};

/**
 * Generate a single-use cryptographically secure 6-digit OTP and dispatch instructions
 */
export const requestPasswordReset = async (email) => {
  const normalizedEmail = email.toLowerCase().trim();
  logger.info(`[Auth] Password reset requested for email ending with: ***@${normalizedEmail.split('@')[1] || 'unknown'}`);

  const user = await User.findOne({ email: normalizedEmail });

  // Generic message always returned to prevent user enumeration
  const genericResponse = {
    message: 'If an account exists with this email, password reset instructions will be sent.'
  };

  if (!user) {
    logger.info('[Auth] Password reset: No registered user found matching normalized email. Returning generic success response to prevent account enumeration.');
    return genericResponse;
  }

  if (user.status === 'suspended') {
    logger.warn('[Auth] Password reset: Account is suspended. Suppressing OTP dispatch.');
    return genericResponse;
  }

  logger.info(`[Auth] Password reset: User account found (ID: ${user._id}, Role: ${user.role}). Proceeding with OTP generation.`);

  // Enforce 60-second cooldown between OTP requests for the same account
  const now = Date.now();
  if (user.passwordResetCooldown && user.passwordResetCooldown.getTime() > now) {
    const remainingSeconds = Math.ceil((user.passwordResetCooldown.getTime() - now) / 1000);
    logger.warn(`[Auth] Password reset cooldown active for account ${user._id}: ${remainingSeconds}s remaining.`);
    throw new AppError(`Please wait ${remainingSeconds} seconds before requesting a new verification code.`, 429);
  }

  // Generate cryptographically secure 6-digit numeric OTP (100000 - 999999)
  const otp = crypto.randomInt(100000, 1000000).toString();

  // Store SHA-256 hash of OTP with 10-minute expiration
  const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');
  user.passwordResetOtp = hashedOtp;
  user.passwordResetOtpExpires = new Date(now + 10 * 60 * 1000); // 10 minutes
  user.passwordResetAttempts = 0; // Reset failed attempts counter
  user.passwordResetCooldown = new Date(now + 60 * 1000); // 60s cooldown

  // Also maintain backward-compatible token for direct URL reset if needed
  const resetToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  user.passwordResetToken = hashedToken;
  user.passwordResetExpires = new Date(now + 10 * 60 * 1000);

  // Save without triggering password re-hash
  await user.save({ validateBeforeSave: false });

  // Dispatch OTP email
  try {
    logger.info(`[Auth] Dispatching password reset OTP email for account ${user._id}...`);
    const emailResult = await sendPasswordResetOtpEmail({
      email: user.email,
      name: user.name,
      otp
    });
    if (emailResult && emailResult.delivered === false && !emailResult.simulated) {
      logger.error(`[Auth] Failed to deliver OTP email to account ${user._id}: ${emailResult.error || 'Unknown SMTP error'}`);
      throw new AppError('Unable to send verification email at this time. Please try again later.', 502);
    }
    logger.info(`[Auth] Password reset OTP email dispatch completed (delivered=${emailResult?.delivered}, simulated=${Boolean(emailResult?.simulated)}).`);
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.error(`[Auth] Error dispatching reset OTP email for account ${user._id}: ${err.message}`);
    throw new AppError('Unable to send verification email at this time. Please try again later.', 502);
  }

  return genericResponse;
};

/**
 * Verify 6-digit OTP, enforce maximum 5 attempts, and issue a temporary single-use reset ticket
 */
export const verifyPasswordResetOtp = async ({ email, otp }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordResetOtp');

  if (!user) {
    throw new AppError('Invalid or expired verification code.', 400);
  }

  // Check if OTP has expired
  if (!user.passwordResetOtpExpires || user.passwordResetOtpExpires < new Date()) {
    user.passwordResetOtp = undefined;
    user.passwordResetOtpExpires = undefined;
    user.passwordResetAttempts = 0;
    await user.save({ validateBeforeSave: false });
    throw new AppError('Verification code has expired. Please request a new code.', 400);
  }

  // Check attempt threshold (max 5 attempts)
  if (user.passwordResetAttempts >= 5) {
    user.passwordResetOtp = undefined;
    user.passwordResetOtpExpires = undefined;
    user.passwordResetAttempts = 0;
    await user.save({ validateBeforeSave: false });
    throw new AppError('Maximum verification attempts exceeded. Please request a new code.', 429);
  }

  // Hash candidate OTP to compare with stored hash
  const candidateHash = crypto.createHash('sha256').update(otp.trim()).digest('hex');

  if (candidateHash !== user.passwordResetOtp) {
    user.passwordResetAttempts = (user.passwordResetAttempts || 0) + 1;
    await user.save({ validateBeforeSave: false });
    const remainingAttempts = 5 - user.passwordResetAttempts;
    if (remainingAttempts <= 0) {
      user.passwordResetOtp = undefined;
      user.passwordResetOtpExpires = undefined;
      user.passwordResetAttempts = 0;
      await user.save({ validateBeforeSave: false });
      throw new AppError('Maximum verification attempts exceeded. Please request a new code.', 429);
    }
    throw new AppError(`Invalid verification code. ${remainingAttempts} attempts remaining.`, 400);
  }

  // OTP verified! Generate a single-use authorization reset ticket
  const resetTicket = crypto.randomBytes(32).toString('hex');
  const hashedTicket = crypto.createHash('sha256').update(resetTicket).digest('hex');

  // Consume/invalidate OTP and set reset ticket (valid for 10 minutes)
  user.passwordResetOtp = undefined;
  user.passwordResetOtpExpires = undefined;
  user.passwordResetAttempts = 0;
  user.passwordResetToken = hashedTicket;
  user.passwordResetExpires = new Date(Date.now() + 10 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  return {
    message: 'Verification code confirmed. You can now set a new password.',
    resetTicket
  };
};

/**
 * Verify hashed reset ticket/token, validate expiration, and securely set new password
 */
export const resetPasswordWithToken = async ({ token, resetTicket, password }) => {
  const candidateToken = (resetTicket || token || '').trim();

  if (!candidateToken) {
    throw new AppError('Password reset authorization token is required', 400);
  }

  // Hash token to compare with stored hash
  const hashedToken = crypto.createHash('sha256').update(candidateToken).digest('hex');

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: new Date() }
  }).select('+password');

  if (!user) {
    throw new AppError('Password reset link or code is invalid or has expired', 400);
  }

  // Update password, invalidate single-use token, and increment tokenVersion to revoke all active sessions
  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.passwordResetOtp = undefined;
  user.passwordResetOtpExpires = undefined;
  user.passwordResetAttempts = 0;
  user.passwordResetCooldown = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;

  // Pre-save hook hashes user.password with bcrypt salt 12
  await user.save();

  return {
    message: 'Password has been reset successfully. You can now sign in with your new password.'
  };
};
