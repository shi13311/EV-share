import crypto from 'crypto';
import {
  Payment,
  Booking,
  User,
  WebhookEvent,
  Charger
} from '../models/index.js';
import { getPaymentProvider } from './providers/index.js';
import { calculateFinalAmount, toMinorUnits, fromMinorUnits } from './pricing.service.js';
import {
  acquirePaymentLock,
  buildPaymentLockKey,
  releaseLock
} from './lock.service.js';
import { invalidateChargerAvailabilityCache } from './cache.service.js';
import { dispatchNotificationSafe } from './notification.service.js';
import { config } from '../config/env.js';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
  ConflictError,
  AppError
} from '../utils/appError.js';
import { logger } from '../utils/logger.js';

/**
 * Payment Service
 * Secure payment lifecycle orchestration, provider abstraction,
 * signature validation, and double-payment prevention.
 */

/**
 * 1. Create a Payment Order for a confirmed charging reservation
 *
 * @param {object} params
 * @param {string} params.bookingId
 * @param {string} params.userId - Authenticated driver ID
 * @returns {Promise<object>} Order details and public key for client checkout
 */
export const createPaymentOrder = async ({ bookingId, userId, method }) => {
  // 1. Validate Driver Account
  const driver = await User.findById(userId);
  if (!driver) {
    throw new NotFoundError('Driver account not found');
  }
  if (driver.role !== 'driver') {
    throw new ForbiddenError('Only drivers can initiate payments for bookings');
  }
  if (driver.status !== 'active') {
    throw new ForbiddenError('Driver account is not active');
  }

  // 2. Validate Booking
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking reservation not found');
  }

  // 3. Verify Ownership
  if (booking.driver.toString() !== userId.toString()) {
    throw new ForbiddenError('You can only make payments for your own bookings');
  }

  // 4. Validate Booking State
  if (['CANCELLED', 'EXPIRED'].includes(booking.status)) {
    throw new BadRequestError(`Cannot initiate payment for a ${booking.status.toLowerCase()} booking`);
  }

  if (booking.paymentStatus === 'PAID') {
    throw new BadRequestError('This booking is already paid');
  }

  // 5. Check Payment Timeout
  // Pay on Arrival bookings do not have an online payment timeout.
  const now = new Date();
  if (
    booking.paymentMethod !== 'PAY_ON_ARRIVAL' &&
    booking.paymentDueAt &&
    booking.paymentDueAt < now &&
    booking.paymentStatus === 'UNPAID'
  ) {
    booking.status = 'EXPIRED';
    booking.paymentStatus = 'FAILED';
    await booking.save();
    await invalidateChargerAvailabilityCache(booking.charger);
    throw new BadRequestError('Payment window has expired for this booking');
  }

  const provider = getPaymentProvider('RAZORPAY');
  const keyId = (config.razorpay.keyId || process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (config.razorpay.keySecret || process.env.RAZORPAY_KEY_SECRET || '').trim();
  const isConfigured = Boolean(keyId && keySecret);

  // 7. Check for Existing Active Order (Idempotency)
  const existingPayment = await Payment.findOne({
    booking: booking._id,
    status: { $in: ['CREATED', 'PENDING'] }
  }).sort({ createdAt: -1 });

  if (existingPayment && existingPayment.providerOrderId) {
    return {
      paymentId: existingPayment._id,
      orderId: existingPayment.providerOrderId,
      amount: existingPayment.amount,
      amountInMinorUnits: toMinorUnits(existingPayment.amount, existingPayment.currency),
      currency: existingPayment.currency,
      keyId: provider.getKeyId ? provider.getKeyId() : null,
      isConfigured,
      isSandbox: provider.isSandbox,
      reused: true
    };
  }

  // 8. Calculate Final Payable Amount Server-Side (Never Trust Client Amount)
  const finalAmount = calculateFinalAmount(booking.pricingSnapshot, booking.durationMinutes);

  // 9. Create Provider Order
  const providerOrder = await provider.createOrder({
    amountInMinorUnits: finalAmount.amountInMinorUnits,
    currency: finalAmount.currency,
    receipt: booking.bookingCode || String(booking._id),
    notes: {
      bookingId: booking._id.toString(),
      driverId: userId.toString(),
      chargerId: booking.charger.toString(),
      method: method || 'CARD'
    }
  });

  // 10. Persist Payment Record
  const payment = new Payment({
    booking: booking._id,
    driver: userId,
    host: booking.host,
    provider: provider.name,
    providerOrderId: providerOrder.id,
    amount: finalAmount.total,
    currency: finalAmount.currency,
    method: method || 'CARD',
    status: 'CREATED',
    metadata: {
      breakdown: finalAmount,
      bookingCode: booking.bookingCode,
      durationMinutes: booking.durationMinutes
    }
  });

  await payment.save();

  // 11. Update Booking with Payment Reference and PENDING Payment Status
  booking.payment = payment._id;
  booking.paymentStatus = 'PENDING';
  if (method) {
    booking.paymentMethod = method;
  }
  await booking.save();

  return {
    paymentId: payment._id,
    orderId: providerOrder.id,
    amount: payment.amount,
    amountInMinorUnits: finalAmount.amountInMinorUnits,
    currency: payment.currency,
    keyId: provider.getKeyId ? provider.getKeyId() : null,
    isConfigured,
    isSandbox: provider.isSandbox
  };
};

/**
 * 2. Verify Payment Signature (HMAC SHA-256) and complete payment
 *
 * @param {object} params
 * @param {string} [params.paymentId]
 * @param {string} [params.bookingId]
 * @param {string} [params.providerOrderId]
 * @param {string} params.providerPaymentId
 * @param {string} params.providerSignature
 * @param {string} [params.userId]
 * @returns {Promise<object>}
 */
export const verifyPayment = async ({
  paymentId,
  bookingId,
  providerOrderId,
  providerPaymentId,
  providerSignature,
  userId
}) => {
  if (!providerPaymentId || !providerSignature) {
    throw new BadRequestError('Provider payment ID and signature are required for verification');
  }

  // 1. Locate Payment Document
  let payment = null;
  if (paymentId) {
    payment = await Payment.findById(paymentId);
  } else if (providerOrderId) {
    payment = await Payment.findOne({ providerOrderId });
  } else if (bookingId) {
    payment = await Payment.findOne({ booking: bookingId }).sort({ createdAt: -1 });
  }

  if (!payment) {
    throw new NotFoundError('Payment transaction not found');
  }

  // 2. Authorize Driver
  if (userId && payment.driver.toString() !== userId.toString()) {
    throw new ForbiddenError('You can only verify payments for your own bookings');
  }

  // 3. Acquire Distributed Payment Lock to prevent concurrent verification race conditions
  const lockToken = await acquirePaymentLock(payment._id.toString(), 30);

  try {
    // 4. Re-fetch payment in case another worker already processed it
    const freshPayment = await Payment.findById(payment._id);
    if (!freshPayment) {
      throw new NotFoundError('Payment transaction no longer exists');
    }

    // Idempotency: If already paid, return early
    if (freshPayment.status === 'PAID') {
      const currentBooking = await Booking.findById(freshPayment.booking);
      return {
        success: true,
        payment: freshPayment,
        booking: currentBooking,
        message: 'Payment has already been confirmed'
      };
    }

    // 5. Verify HMAC Signature with Provider
    const provider = getPaymentProvider(freshPayment.provider);
    const orderIdToVerify = freshPayment.providerOrderId || providerOrderId;

    const isValid = provider.verifyPaymentSignature({
      orderId: orderIdToVerify,
      paymentId: providerPaymentId,
      signature: providerSignature
    });

    if (!isValid) {
      freshPayment.status = 'FAILED';
      freshPayment.failureReason = 'Payment signature verification failed';
      freshPayment.providerPaymentId = providerPaymentId;
      freshPayment.providerSignature = providerSignature;
      await freshPayment.save();

      await Booking.findByIdAndUpdate(freshPayment.booking, { paymentStatus: 'FAILED' });

      await dispatchNotificationSafe({
        recipientId: freshPayment.driver,
        type: 'PAYMENT_FAILED',
        title: 'Payment Failed',
        message: 'Payment processing failed. Please retry your payment.',
        data: {
          bookingId: freshPayment.booking,
          paymentId: freshPayment._id
        },
        priority: 'HIGH',
        eventKey: `payment:${freshPayment._id}:failed`
      });

      throw new BadRequestError('Payment signature verification failed');
    }

    // 6. Update Payment as PAID
    freshPayment.status = 'PAID';
    freshPayment.providerPaymentId = providerPaymentId;
    freshPayment.providerSignature = providerSignature;
    freshPayment.paidAt = new Date();
    freshPayment.failureReason = null;
    await freshPayment.save();

    // 7. Update Booking Payment Status to PAID (Reservation remains CONFIRMED, slot reserved)
    const booking = await Booking.findById(freshPayment.booking);
    if (booking) {
      booking.paymentStatus = 'PAID';
      booking.payment = freshPayment._id;
      await booking.save();
    }

    // Dispatch PAYMENT_SUCCESS notification safely
    await dispatchNotificationSafe({
      recipientId: freshPayment.driver,
      type: 'PAYMENT_SUCCESS',
      title: 'Payment Successful',
      message: `Payment of ${freshPayment.currency} ${freshPayment.amount} confirmed for your booking.`,
      data: {
        bookingId: freshPayment.booking,
        paymentId: freshPayment._id,
        amount: freshPayment.amount,
        currency: freshPayment.currency
      },
      priority: 'HIGH',
      eventKey: `payment:${freshPayment._id}:paid`
    });

    return {
      success: true,
      payment: freshPayment,
      booking
    };
  } finally {
    // 8. Release Payment Lock
    await releaseLock(buildPaymentLockKey(payment._id.toString()), lockToken);
  }
};

/**
 * 3. Handle Provider Webhook Events (Raw body HMAC signature verified)
 *
 * @param {object} params
 * @param {Buffer|string} params.rawBody
 * @param {string} params.signature
 * @param {object} params.headers
 * @param {object} params.body
 * @returns {Promise<object>}
 */
export const handleWebhook = async ({ rawBody, signature, headers = {}, body = {} }) => {
  const provider = getPaymentProvider('RAZORPAY');

  // 1. Verify Webhook Signature against unparsed raw body
  const isValid = provider.verifyWebhookSignature({
    rawBody,
    signature
  });

  if (!isValid) {
    logger.warn('Razorpay webhook signature verification failed');
    throw new BadRequestError('Invalid webhook signature');
  }

  // 2. Identify Event ID for Strict Idempotency / Replay Attack Protection
  const eventId =
    headers['x-razorpay-event-id'] ||
    body.id ||
    body.event_id ||
    crypto.createHash('sha256').update(String(rawBody)).digest('hex');

  const eventType = body.event || 'unknown';

  // Check if event was already recorded
  const existingEvent = await WebhookEvent.findOne({
    provider: provider.name,
    eventId
  });

  if (existingEvent && existingEvent.processed) {
    logger.info(`Webhook event [${eventId}] already processed. Returning 200 OK.`);
    return { status: 'already_processed', eventId };
  }

  let webhookEvent = existingEvent;
  if (!webhookEvent) {
    webhookEvent = new WebhookEvent({
      provider: provider.name,
      eventId,
      eventType,
      payload: body,
      processed: false
    });
    try {
      await webhookEvent.save();
    } catch (err) {
      // If duplicate key error due to parallel webhook delivery, return early
      if (err.code === 11000) {
        return { status: 'already_processed', eventId };
      }
      throw err;
    }
  }

  // 3. Process Event Dispatch
  try {
    switch (eventType) {
      case 'payment.captured':
      case 'order.paid': {
        const paymentEntity = body.payload?.payment?.entity;
        const orderEntity = body.payload?.order?.entity;
        const providerOrderId = orderEntity?.id || paymentEntity?.order_id;
        const providerPaymentId = paymentEntity?.id;

        const payment = await Payment.findOne({
          $or: [
            ...(providerOrderId ? [{ providerOrderId }] : []),
            ...(providerPaymentId ? [{ providerPaymentId }] : [])
          ]
        });

        if (payment && payment.status !== 'PAID') {
          const lockToken = await acquirePaymentLock(payment._id.toString(), 30);
          try {
            payment.status = 'PAID';
            payment.providerPaymentId = providerPaymentId || payment.providerPaymentId;
            payment.paidAt = new Date();
            if (paymentEntity?.method) {
              payment.method = paymentEntity.method;
            }
            await payment.save();

            await Booking.findByIdAndUpdate(payment.booking, {
              paymentStatus: 'PAID',
              payment: payment._id
            });
            logger.info(`Webhook successfully confirmed Payment [${payment._id}] as PAID.`);

            await dispatchNotificationSafe({
              recipientId: payment.driver,
              type: 'PAYMENT_SUCCESS',
              title: 'Payment Successful',
              message: `Payment of ${payment.currency} ${payment.amount} confirmed for your booking.`,
              data: {
                bookingId: payment.booking,
                paymentId: payment._id,
                amount: payment.amount,
                currency: payment.currency
              },
              priority: 'HIGH',
              eventKey: `payment:${payment._id}:paid`
            });
          } finally {
            await releaseLock(buildPaymentLockKey(payment._id.toString()), lockToken);
          }
        }
        break;
      }

      case 'payment.failed': {
        const paymentEntity = body.payload?.payment?.entity;
        const providerOrderId = paymentEntity?.order_id;
        const providerPaymentId = paymentEntity?.id;

        const payment = await Payment.findOne({
          $or: [
            ...(providerOrderId ? [{ providerOrderId }] : []),
            ...(providerPaymentId ? [{ providerPaymentId }] : [])
          ]
        });

        if (payment && payment.status !== 'PAID') {
          payment.status = 'FAILED';
          payment.failureReason = paymentEntity?.error_description || 'Payment failed via gateway';
          await payment.save();

          await Booking.findByIdAndUpdate(payment.booking, {
            paymentStatus: 'FAILED'
          });
          logger.info(`Webhook marked Payment [${payment._id}] as FAILED.`);

          await dispatchNotificationSafe({
            recipientId: payment.driver,
            type: 'PAYMENT_FAILED',
            title: 'Payment Failed',
            message: 'Payment processing failed. Please retry your payment.',
            data: {
              bookingId: payment.booking,
              paymentId: payment._id
            },
            priority: 'HIGH',
            eventKey: `payment:${payment._id}:failed`
          });
        }
        break;
      }

      case 'refund.processed': {
        const refundEntity = body.payload?.refund?.entity;
        const providerPaymentId = refundEntity?.payment_id;

        if (providerPaymentId) {
          const payment = await Payment.findOne({ providerPaymentId });
          if (payment) {
            payment.status = 'REFUNDED';
            payment.refundedAt = new Date();
            payment.refunds.push({
              providerRefundId: refundEntity.id,
              amount: fromMinorUnits(refundEntity.amount),
              reason: refundEntity.notes?.reason || 'Processed via webhook',
              status: 'processed'
            });
            await payment.save();

            await Booking.findByIdAndUpdate(payment.booking, {
              paymentStatus: 'REFUNDED'
            });
            logger.info(`Webhook marked Payment [${payment._id}] as REFUNDED.`);

            await dispatchNotificationSafe({
              recipientId: payment.driver,
              type: 'PAYMENT_REFUNDED',
              title: 'Refund Processed',
              message: `A refund of ${payment.currency} ${fromMinorUnits(refundEntity.amount)} has been initiated for your booking.`,
              data: {
                bookingId: payment.booking,
                paymentId: payment._id
              },
              priority: 'HIGH',
              eventKey: `payment:${payment._id}:refunded:${refundEntity.id}`
            });
          }
        }
        break;
      }

      default:
        logger.info(`Webhook event [${eventType}] ignored (not actionable).`);
        break;
    }

    webhookEvent.processed = true;
    webhookEvent.processedAt = new Date();
    await webhookEvent.save();

    return { status: 'success', eventId };
  } catch (err) {
    webhookEvent.error = err.message;
    await webhookEvent.save();
    throw err;
  }
};

/**
 * 4. Process Refund Workflow
 *
 * @param {object} params
 * @param {string} params.paymentId
 * @param {number} [params.amount] - Optional partial refund amount
 * @param {string} [params.reason]
 * @param {string} params.userId
 * @param {string} params.userRole
 * @returns {Promise<object>}
 */
export const processRefund = async ({
  paymentId,
  amount,
  reason = 'Customer requested refund',
  userId,
  userRole
}) => {
  // Only Admin or Host of the booking charger can issue refunds
  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw new NotFoundError('Payment transaction not found');
  }

  if (userRole !== 'admin' && payment.host.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to refund this transaction');
  }

  if (payment.status !== 'PAID') {
    throw new BadRequestError(`Cannot refund a payment with status [${payment.status}]`);
  }

  const refundAmount = amount ? Number(amount) : payment.amount;
  if (isNaN(refundAmount) || refundAmount <= 0 || refundAmount > payment.amount) {
    throw new BadRequestError('Invalid refund amount specified');
  }

  const lockToken = await acquirePaymentLock(payment._id.toString(), 30);

  try {
    const provider = getPaymentProvider(payment.provider);
    const refundResult = await provider.refund({
      providerPaymentId: payment.providerPaymentId,
      amountInMinorUnits: toMinorUnits(refundAmount, payment.currency),
      notes: { reason, initiatedBy: userId.toString() }
    });

    const isFullRefund = refundAmount >= payment.amount;
    payment.status = isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    payment.refundedAt = new Date();
    payment.refunds.push({
      refundId: crypto.randomUUID(),
      providerRefundId: refundResult.id,
      amount: refundAmount,
      reason,
      status: refundResult.status || 'processed',
      createdAt: new Date()
    });
    await payment.save();

    await Booking.findByIdAndUpdate(payment.booking, {
      paymentStatus: payment.status
    });

    await dispatchNotificationSafe({
      recipientId: payment.driver,
      type: 'PAYMENT_REFUNDED',
      title: 'Refund Processed',
      message: `A refund of ${payment.currency} ${refundAmount} has been processed for your booking.`,
      data: {
        bookingId: payment.booking,
        paymentId: payment._id,
        amount: refundAmount
      },
      priority: 'HIGH',
      eventKey: `payment:${payment._id}:refunded:${refundResult.id || Date.now()}`
    });

    return {
      success: true,
      payment,
      refund: refundResult
    };
  } finally {
    await releaseLock(buildPaymentLockKey(payment._id.toString()), lockToken);
  }
};

/**
 * 5. Fetch Driver's Payment History (Paginated)
 *
 * @param {object} params
 * @param {string} params.driverId
 * @param {number} [params.page=1]
 * @param {number} [params.limit=10]
 * @param {string} [params.status]
 * @returns {Promise<object>}
 */
export const getDriverPayments = async ({ driverId, page = 1, limit = 10, status }) => {
  const query = { driver: driverId };
  if (status) {
    query.status = status.toUpperCase();
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [payments, total] = await Promise.all([
    Payment.find(query)
      .populate('booking', 'bookingCode date startTime endTime durationMinutes status pricingSnapshot')
      .populate('host', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Payment.countDocuments(query)
  ]);

  return {
    payments,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum)
    }
  };
};

/**
 * 6. Get Payment Details by ID with RBAC Enforcement
 *
 * @param {object} params
 * @param {string} params.paymentId
 * @param {string} params.userId
 * @param {string} params.userRole
 * @returns {Promise<object>}
 */
export const getPaymentById = async ({ paymentId, userId, userRole }) => {
  const payment = await Payment.findById(paymentId)
    .populate('booking')
    .populate('driver', 'name email')
    .populate('host', 'name email')
    .lean();

  if (!payment) {
    throw new NotFoundError('Payment transaction not found');
  }

  // RBAC Access Control
  const isDriver = payment.driver?._id ? payment.driver._id.toString() === userId.toString() : payment.driver.toString() === userId.toString();
  const isHost = payment.host?._id ? payment.host._id.toString() === userId.toString() : payment.host.toString() === userId.toString();
  const isAdmin = userRole === 'admin';

  if (!isDriver && !isHost && !isAdmin) {
    throw new ForbiddenError('You are not authorized to view this payment');
  }

  return payment;
};

/**
 * 7. Reconcile Payment Status with Provider (Manual/Admin trigger)
 *
 * @param {string} paymentId
 * @returns {Promise<object>}
 */
export const reconcilePayment = async (paymentId) => {
  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw new NotFoundError('Payment transaction not found');
  }

  if (!payment.providerPaymentId) {
    return { reconciled: false, status: payment.status, message: 'No provider payment ID to reconcile' };
  }

  const provider = getPaymentProvider(payment.provider);
  const providerData = await provider.fetchPayment(payment.providerPaymentId);

  if (providerData && providerData.status === 'captured' && payment.status !== 'PAID') {
    payment.status = 'PAID';
    payment.paidAt = new Date();
    await payment.save();

    await Booking.findByIdAndUpdate(payment.booking, { paymentStatus: 'PAID' });
    return { reconciled: true, status: 'PAID', providerData };
  }

  return { reconciled: false, status: payment.status, providerData };
};

export default {
  createPaymentOrder,
  verifyPayment,
  handleWebhook,
  processRefund,
  getDriverPayments,
  getPaymentById,
  reconcilePayment
};
