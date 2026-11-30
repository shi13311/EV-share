import {
  createPaymentOrder,
  verifyPayment,
  handleWebhook,
  processRefund,
  getDriverPayments,
  getPaymentById,
  reconcilePayment
} from '../services/payment.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { config } from '../config/env.js';

/**
 * POST /api/payments/create-order
 * Driver initiates payment order for a confirmed booking
 */
export const createOrderHandler = async (req, res, next) => {
  try {
    const { bookingId, method } = req.body;
    const result = await createPaymentOrder({
      bookingId,
      userId: req.user._id,
      method
    });

    return sendSuccess(res, 201, 'Payment order created successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/verify
 * Driver submits payment confirmation and HMAC signature
 */
export const verifyPaymentHandler = async (req, res, next) => {
  try {
    const {
      paymentId,
      bookingId,
      providerOrderId,
      providerPaymentId,
      providerSignature
    } = req.body;

    const result = await verifyPayment({
      paymentId,
      bookingId,
      providerOrderId,
      providerPaymentId,
      providerSignature,
      userId: req.user._id
    });

    return sendSuccess(res, 200, 'Payment verified successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/webhook
 * Public endpoint receiving raw webhooks from Razorpay
 */
export const webhookHandler = async (req, res, next) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const result = await handleWebhook({
      rawBody: req.rawBody,
      signature,
      headers: req.headers,
      body: req.body
    });

    return res.status(200).json({ status: 'ok', received: true, ...result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/payments/my
 * Driver fetches their own payment transaction history
 */
export const getMyPaymentsHandler = async (req, res, next) => {
  try {
    const { page, limit, status } = req.query;
    const result = await getDriverPayments({
      driverId: req.user._id,
      page,
      limit,
      status
    });

    return sendSuccess(res, 200, 'Payment history retrieved successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/payments/:id
 * Retrieve details for a specific payment transaction (Driver/Host/Admin)
 */
export const getPaymentByIdHandler = async (req, res, next) => {
  try {
    const payment = await getPaymentById({
      paymentId: req.params.id,
      userId: req.user._id,
      userRole: req.user.role
    });

    return sendSuccess(res, 200, 'Payment details retrieved successfully', { payment });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/:id/refund
 * Issue full or partial refund for a paid transaction (Admin/Host)
 */
export const refundHandler = async (req, res, next) => {
  try {
    const { amount, reason } = req.body;
    const result = await processRefund({
      paymentId: req.params.id,
      amount,
      reason,
      userId: req.user._id,
      userRole: req.user.role
    });

    return sendSuccess(res, 200, 'Refund processed successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/:id/reconcile
 * Admin/System reconciliation of payment with gateway
 */
export const reconcileHandler = async (req, res, next) => {
  try {
    const result = await reconcilePayment(req.params.id);
    return sendSuccess(res, 200, 'Payment reconciled with gateway', result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/payments/config
 * Return payment gateway readiness, sandbox status, and supported methods
 */
export const getPaymentConfigHandler = async (req, res, next) => {
  try {
    const keyId = (config.razorpay.keyId || process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (config.razorpay.keySecret || process.env.RAZORPAY_KEY_SECRET || '').trim();
    const isConfigured = Boolean(keyId && keySecret);
    return sendSuccess(res, 200, 'Payment gateway configuration retrieved', {
      gateway: 'RAZORPAY',
      isConfigured,
      isSandbox: !isConfigured,
      keyId: isConfigured ? keyId : null,
      currency: 'INR',
      supportedMethods: [
        { id: 'UPI', label: 'UPI', description: 'Google Pay, PhonePe, Paytm, QR', online: true },
        { id: 'CARD', label: 'Debit / Credit Card', description: 'Visa, Mastercard, RuPay', online: true },
        { id: 'NETBANKING', label: 'Net Banking', description: 'All Indian banks supported', online: true },
        { id: 'PAY_ON_ARRIVAL', label: 'Pay on Arrival', description: 'Pay at charging location', online: false }
      ]
    });
  } catch (error) {
    next(error);
  }
};

export default {
  createOrderHandler,
  verifyPaymentHandler,
  webhookHandler,
  getMyPaymentsHandler,
  getPaymentByIdHandler,
  refundHandler,
  reconcileHandler,
  getPaymentConfigHandler
};
