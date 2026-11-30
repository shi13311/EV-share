import mongoose from 'mongoose';

export const ADMIN_LOG_ACTIONS = [
  'USER_SUSPENDED',
  'USER_REACTIVATED',
  'CHARGER_APPROVED',
  'CHARGER_REJECTED',
  'CHARGER_UNLISTED',
  'CHARGER_LISTED',
  'BOOKING_CANCELLED',
  'PAYMENT_REFUNDED',
  'REVIEW_MODERATED',
  'REPORT_RESOLVED',
  'REPORT_DISMISSED',
  'NOTIFICATION_BROADCAST',
  'SETTING_UPDATED'
];

export const ADMIN_ENTITY_TYPES = [
  'User',
  'Charger',
  'Booking',
  'Payment',
  'Review',
  'ReviewReport',
  'Notification',
  'System'
];

const adminLogSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    action: {
      type: String,
      required: true,
      enum: ADMIN_LOG_ACTIONS,
      index: true
    },
    entityType: {
      type: String,
      required: true,
      enum: ADMIN_ENTITY_TYPES,
      index: true
    },
    entityId: {
      type: String,
      default: null,
      index: true
    },
    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true
    },
    reason: {
      type: String,
      trim: true,
      default: ''
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    ipAddress: {
      type: String,
      default: null
    },
    userAgent: {
      type: String,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

adminLogSchema.index({ createdAt: -1 });
adminLogSchema.index({ action: 1, createdAt: -1 });
adminLogSchema.index({ admin: 1, createdAt: -1 });
adminLogSchema.index({ entityType: 1, entityId: 1 });

const AdminLog = mongoose.model('AdminLog', adminLogSchema);

export default AdminLog;
