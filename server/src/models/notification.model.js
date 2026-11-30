import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'BOOKING_CREATED',
  'BOOKING_CONFIRMED',
  'BOOKING_CANCELLED',
  'BOOKING_COMPLETED',
  'PAYMENT_SUCCESS',
  'PAYMENT_FAILED',
  'PAYMENT_REFUNDED',
  'PAYMENT_ACTION_REQUIRED',
  'CHARGER_APPROVED',
  'CHARGER_REJECTED',
  'CHARGER_UNLISTED',
  'REVIEW_RECEIVED',
  'REVIEW_REPLY_RECEIVED',
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_REACTIVATED',
  'SYSTEM'
];

export const NOTIFICATION_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Notification recipient is required'],
      index: true
    },
    type: {
      type: String,
      required: [true, 'Notification type is required'],
      enum: {
        values: NOTIFICATION_TYPES,
        message: '{VALUE} is not a valid notification type'
      }
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
      maxlength: [150, 'Title cannot exceed 150 characters']
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
      maxlength: [1000, 'Message cannot exceed 1000 characters']
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    priority: {
      type: String,
      enum: {
        values: NOTIFICATION_PRIORITIES,
        message: '{VALUE} is not a valid priority'
      },
      default: 'MEDIUM'
    },
    eventKey: {
      type: String,
      trim: true,
      default: null
    },
    readAt: {
      type: Date,
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

// Compound indexes for optimal sorting and unread filtering
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isDeleted: 1, createdAt: -1 });

// Unique compound index for duplicate-event protection (sparse so null eventKeys do not collide)
notificationSchema.index(
  { recipient: 1, eventKey: 1 },
  {
    unique: true,
    partialFilterExpression: { eventKey: { $type: 'string' } }
  }
);

/**
 * Virtual for boolean read state
 */
notificationSchema.virtual('isRead').get(function () {
  return this.readAt !== null;
});

notificationSchema.set('toJSON', { virtuals: true });
notificationSchema.set('toObject', { virtuals: true });

export const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
