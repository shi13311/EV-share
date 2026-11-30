import mongoose from 'mongoose';

export const PAYMENT_STATUSES = [
  'CREATED',
  'PENDING',
  'AUTHORIZED',
  'PAID',
  'FAILED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED'
];

export const PAYMENT_PROVIDERS = ['RAZORPAY', 'STRIPE', 'TEST'];

const refundItemSchema = new mongoose.Schema(
  {
    refundId: { type: String },
    providerRefundId: { type: String },
    amount: { type: Number, required: true },
    reason: { type: String, default: 'Customer requested' },
    status: { type: String, default: 'processed' },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: [true, 'Booking reference is required']
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Driver reference is required']
    },
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Host reference is required']
    },
    provider: {
      type: String,
      enum: PAYMENT_PROVIDERS,
      default: 'RAZORPAY'
    },
    providerOrderId: {
      type: String,
      trim: true,
      index: true
    },
    providerPaymentId: {
      type: String,
      trim: true,
      index: true
    },
    providerSignature: {
      type: String,
      trim: true
    },
    amount: {
      type: Number,
      required: [true, 'Payment amount is required'],
      min: [0, 'Amount must be non-negative']
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true
    },
    status: {
      type: String,
      enum: {
        values: PAYMENT_STATUSES,
        message: '{VALUE} is not a valid payment status'
      },
      default: 'CREATED',
      index: true
    },
    method: {
      type: String,
      default: null
    },
    failureReason: {
      type: String,
      default: null
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    paidAt: {
      type: Date,
      default: null
    },
    refundedAt: {
      type: Date,
      default: null
    },
    refunds: [refundItemSchema]
  },
  {
    timestamps: true
  }
);

// Indexes for query performance
paymentSchema.index({ booking: 1 });
paymentSchema.index({ driver: 1, createdAt: -1 });
paymentSchema.index({ host: 1, createdAt: -1 });
paymentSchema.index({ provider: 1, providerOrderId: 1 });

const Payment = mongoose.model('Payment', paymentSchema);

export { Payment };
export default Payment;
