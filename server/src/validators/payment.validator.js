import mongoose from 'mongoose';
import { AppError } from '../utils/appError.js';

/**
 * Validate payment order creation request
 */
export const validateCreateOrder = (req, res, next) => {
  const { bookingId } = req.body;

  // Disallow forbidden injected status/payment tampering fields
  const forbiddenFields = ['status', 'paidAt', 'refundedAt', 'driverId', 'hostId'];
  for (const field of forbiddenFields) {
    if (req.body[field] !== undefined) {
      return next(new AppError(`Field '${field}' cannot be supplied in order creation request`, 400));
    }
  }

  if (!bookingId) {
    return next(new AppError('Booking ID is required to initiate payment order', 400));
  }

  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    return next(new AppError('Invalid Booking ID format', 400));
  }

  next();
};

/**
 * Validate payment signature verification request
 */
export const validateVerifyPayment = (req, res, next) => {
  const { paymentId, bookingId, providerOrderId, providerPaymentId, providerSignature } = req.body;

  if (!providerPaymentId || typeof providerPaymentId !== 'string' || !providerPaymentId.trim()) {
    return next(new AppError('Provider payment ID (razorpay_payment_id) is required', 400));
  }

  if (!providerSignature || typeof providerSignature !== 'string' || !providerSignature.trim()) {
    return next(new AppError('Provider signature (razorpay_signature) is required', 400));
  }

  if (!paymentId && !bookingId && !providerOrderId) {
    return next(new AppError('At least one reference (paymentId, bookingId, or providerOrderId) is required', 400));
  }

  if (paymentId && !mongoose.Types.ObjectId.isValid(paymentId)) {
    return next(new AppError('Invalid Payment ID format', 400));
  }

  if (bookingId && !mongoose.Types.ObjectId.isValid(bookingId)) {
    return next(new AppError('Invalid Booking ID format', 400));
  }

  next();
};

/**
 * Validate refund request
 */
export const validateRefund = (req, res, next) => {
  const { amount, reason } = req.body;

  if (amount !== undefined) {
    const num = Number(amount);
    if (isNaN(num) || num <= 0) {
      return next(new AppError('Refund amount must be a positive number', 400));
    }
  }

  if (reason !== undefined && (typeof reason !== 'string' || !reason.trim())) {
    return next(new AppError('Refund reason must be a valid non-empty string', 400));
  }

  next();
};

export default {
  validateCreateOrder,
  validateVerifyPayment,
  validateRefund
};
