import mongoose from 'mongoose';
import crypto from 'crypto';

export const BOOKING_STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'EXPIRED'];
export const BOOKING_PAYMENT_STATUSES = ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'];

/**
 * Generate human-friendly booking reference (e.g. EVS-7F42K9)
 */
export const generateBookingCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `EVS-${code}`;
};

const pricingSnapshotSchema = new mongoose.Schema(
  {
    pricingType: {
      type: String,
      required: true
    },
    amount: {
      type: Number,
      required: true
    },
    currency: {
      type: String,
      default: 'INR'
    },
    subtotal: {
      type: Number,
      required: true
    },
    fees: {
      type: Number,
      default: 0
    },
    platformFee: {
      type: Number,
      default: 0
    },
    tax: {
      type: Number,
      default: 0
    },
    totalAmount: {
      type: Number,
      required: true
    }
  },
  { _id: false }
);

const chargerSnapshotSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    connectorType: { type: String, required: true },
    chargerType: { type: String, required: true },
    powerOutput: { type: Number, required: true }
  },
  { _id: false }
);

const vehicleSnapshotSchema = new mongoose.Schema(
  {
    make: { type: String, required: true },
    model: { type: String, required: true },
    registrationNumber: { type: String, required: true },
    connectorType: { type: String, required: true }
  },
  { _id: false }
);

const cancellationSchema = new mongoose.Schema(
  {
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: {
      type: String,
      trim: true
    },
    cancelledAt: {
      type: Date
    }
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: [true, 'Booking reference code is required'],
      unique: true,
      trim: true,
      uppercase: true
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
    charger: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Charger',
      required: [true, 'Charger reference is required']
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: [true, 'Vehicle reference is required']
    },
    date: {
      type: String,
      required: [true, 'Booking date (YYYY-MM-DD) is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD']
    },
    startTime: {
      type: String,
      required: [true, 'Start time (HH:mm) is required'],
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Start time must be formatted as HH:mm']
    },
    endTime: {
      type: String,
      required: [true, 'End time (HH:mm) is required'],
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'End time must be formatted as HH:mm']
    },
    startAt: {
      type: Date,
      required: [true, 'Normalized start timestamp is required']
    },
    endAt: {
      type: Date,
      required: [true, 'Normalized end timestamp is required']
    },
    durationMinutes: {
      type: Number,
      required: [true, 'Duration in minutes is required'],
      min: [1, 'Duration must be at least 1 minute']
    },
    status: {
      type: String,
      enum: {
        values: BOOKING_STATUSES,
        message: '{VALUE} is not a valid booking status'
      },
      default: 'CONFIRMED'
    },
    pricingSnapshot: {
      type: pricingSnapshotSchema,
      required: [true, 'Pricing snapshot is required']
    },
    chargerSnapshot: {
      type: chargerSnapshotSchema,
      required: [true, 'Charger snapshot is required']
    },
    vehicleSnapshot: {
      type: vehicleSnapshotSchema,
      required: [true, 'Vehicle snapshot is required']
    },
    cancellation: {
      type: cancellationSchema,
      default: null
    },
    paymentMethod: {
      type: String,
      enum: ['UPI', 'CARD', 'NETBANKING', 'PAY_ON_ARRIVAL'],
      default: 'PAY_ON_ARRIVAL'
    },
    paymentStatus: {
      type: String,
      enum: {
        values: BOOKING_PAYMENT_STATUSES,
        message: '{VALUE} is not a valid booking payment status'
      },
      default: 'UNPAID',
      index: true
    },
    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null
    },
    paymentDueAt: {
      type: Date,
      default: null,
      index: true
    }
  },
  {
    timestamps: true
  }
);

// Indexes
bookingSchema.index({ driver: 1, createdAt: -1 });
bookingSchema.index({ host: 1, createdAt: -1 });
bookingSchema.index({ charger: 1, startAt: 1 });
bookingSchema.index({ charger: 1, endAt: 1 });
bookingSchema.index({ charger: 1, status: 1 });
bookingSchema.index({ status: 1, startAt: 1 });
// Compound index for high-performance overlap queries
bookingSchema.index({ charger: 1, status: 1, startAt: 1, endAt: 1 });

const Booking = mongoose.model('Booking', bookingSchema);

export { Booking };
export default Booking;
