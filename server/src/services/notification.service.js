import mongoose from 'mongoose';
import {
  Notification,
  User,
  NOTIFICATION_TYPES,
  NOTIFICATION_PRIORITIES
} from '../models/index.js';
import {
  getUnreadNotificationCountCache,
  setUnreadNotificationCountCache,
  invalidateUnreadNotificationCountCache
} from './cache.service.js';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
  AppError
} from '../utils/appError.js';
import { logger } from '../utils/logger.js';

/**
 * Text sanitization helper: strips HTML tags and trims whitespace
 */
const sanitizeText = (input) => {
  if (typeof input !== 'string') return '';
  return input.replace(/<[^>]*>?/gm, '').trim();
};

/**
 * Sensitive data stripping: removes any credential or secret keys before persisting in notification.data
 */
const sanitizeNotificationData = (data = {}) => {
  if (!data || typeof data !== 'object') return {};
  const cleaned = { ...data };
  const sensitiveKeys = [
    'password',
    'token',
    'secret',
    'card',
    'cardNumber',
    'cvv',
    'upi',
    'pin',
    'signature',
    'authorization',
    'jwt',
    'providerSecret'
  ];

  for (const key of Object.keys(cleaned)) {
    const lowerKey = key.toLowerCase();
    if (sensitiveKeys.some((s) => lowerKey.includes(s.toLowerCase()))) {
      delete cleaned[key];
    }
  }

  return cleaned;
};

/**
 * 1. Create a Notification
 *
 * @param {object} params
 * @param {string|mongoose.Types.ObjectId} params.recipientId - Target User ID
 * @param {string} params.type - One of NOTIFICATION_TYPES
 * @param {string} params.title - Notification headline
 * @param {string} params.message - Notification body
 * @param {object} [params.data={}] - Safe contextual payload (e.g. bookingId, chargerId)
 * @param {string} [params.priority='MEDIUM'] - LOW, MEDIUM, or HIGH
 * @param {string} [params.eventKey=null] - Deterministic idempotency key for deduplication
 * @returns {Promise<object>} Created or existing Notification document
 */
export const createNotification = async ({
  recipientId,
  type,
  title,
  message,
  data = {},
  priority = 'MEDIUM',
  eventKey = null
}) => {
  if (!recipientId) {
    throw new BadRequestError('Recipient ID is required for notification');
  }

  // 1. Validate Recipient Exists
  const recipient = await User.findById(recipientId).select('_id status').lean();
  if (!recipient) {
    throw new NotFoundError('Notification recipient user does not exist');
  }

  // 2. Validate Type
  if (!type || !NOTIFICATION_TYPES.includes(type)) {
    throw new BadRequestError(`Invalid notification type '${type}'. Allowed: ${NOTIFICATION_TYPES.join(', ')}`);
  }

  // 3. Validate Priority
  const cleanPriority = priority && NOTIFICATION_PRIORITIES.includes(priority) ? priority : 'MEDIUM';

  // 4. Sanitize title and message
  const cleanTitle = sanitizeText(title);
  if (!cleanTitle) {
    throw new BadRequestError('Notification title cannot be empty');
  }

  const cleanMessage = sanitizeText(message);
  if (!cleanMessage) {
    throw new BadRequestError('Notification message cannot be empty');
  }

  // 5. Sanitize metadata payload
  const cleanData = sanitizeNotificationData(data);

  // 6. Check duplicate-event idempotency (Application level check)
  if (eventKey) {
    const existing = await Notification.findOne({
      recipient: recipientId,
      eventKey,
      isDeleted: { $ne: true }
    });
    if (existing) {
      logger.info(`Duplicate notification suppressed by eventKey [${eventKey}] for recipient [${recipientId}]`);
      return existing;
    }
  }

  // 7. Persist notification with MongoDB duplicate-key protection
  try {
    const notification = new Notification({
      recipient: recipientId,
      type,
      title: cleanTitle,
      message: cleanMessage,
      data: cleanData,
      priority: cleanPriority,
      eventKey: eventKey || null
    });

    await notification.save();

    // 8. Invalidate unread-count cache
    await invalidateUnreadNotificationCountCache(recipientId.toString());

    return notification;
  } catch (err) {
    // If unique compound index collision occurs on (recipient, eventKey)
    if (err.code === 11000 && eventKey) {
      logger.info(`Duplicate notification caught by database index on eventKey [${eventKey}] for recipient [${recipientId}]`);
      const existing = await Notification.findOne({ recipient: recipientId, eventKey });
      if (existing) return existing;
    }
    throw err;
  }
};

/**
 * Safe notification dispatcher for business events:
 * Catches any notification errors to ensure core transactions (booking, payment) NEVER fail due to notification dispatch.
 *
 * @param {object} params - Same as createNotification
 * @returns {Promise<object|null>}
 */
export const dispatchNotificationSafe = async (params) => {
  try {
    return await createNotification(params);
  } catch (err) {
    logger.error(`Failed to dispatch notification [${params?.type}] to recipient [${params?.recipientId}]: ${err.message}`);
    return null;
  }
};

/**
 * 2. Get Unread Count for a User (with Redis dual-tier caching)
 *
 * @param {string} userId - Authenticated user ID
 * @returns {Promise<number>}
 */
export const getUnreadNotificationCount = async (userId) => {
  const cachedCount = await getUnreadNotificationCountCache(userId);
  if (cachedCount !== null) {
    return cachedCount;
  }

  const count = await Notification.countDocuments({
    recipient: userId,
    readAt: null,
    isDeleted: { $ne: true }
  });

  await setUnreadNotificationCountCache(userId, count, 60);
  return count;
};

/**
 * 3. Get Paginated Notifications for authenticated user
 *
 * @param {string} userId - Authenticated user ID
 * @param {object} query - Query parameters (page, limit, unreadOnly)
 * @returns {Promise<object>}
 */
export const getUserNotifications = async (userId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {
    recipient: userId,
    isDeleted: { $ne: true }
  };

  if (query.unreadOnly === 'true' || query.unreadOnly === true) {
    filter.readAt = null;
  }

  const [total, notifications, unreadCount] = await Promise.all([
    Notification.countDocuments(filter),
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    getUnreadNotificationCount(userId)
  ]);

  return {
    notifications,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    },
    unreadCount
  };
};

/**
 * 4. Mark a single notification as read
 *
 * @param {string} notificationId - Notification ID
 * @param {string} userId - Authenticated user ID
 * @returns {Promise<object>}
 */
export const markNotificationAsRead = async (notificationId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new BadRequestError('Invalid notification ID format');
  }

  const notification = await Notification.findOne({
    _id: notificationId,
    recipient: userId,
    isDeleted: { $ne: true }
  });

  if (!notification) {
    throw new NotFoundError('Notification not found');
  }

  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
    await invalidateUnreadNotificationCountCache(userId);
  }

  return notification;
};

/**
 * 5. Mark all unread notifications as read for a user
 *
 * @param {string} userId - Authenticated user ID
 * @returns {Promise<object>}
 */
export const markAllNotificationsAsRead = async (userId) => {
  const result = await Notification.updateMany(
    {
      recipient: userId,
      readAt: null,
      isDeleted: { $ne: true }
    },
    {
      $set: { readAt: new Date() }
    }
  );

  await setUnreadNotificationCountCache(userId, 0, 60);

  return {
    updatedCount: result.modifiedCount || 0
  };
};

/**
 * 6. Soft-delete a notification
 *
 * @param {string} notificationId - Notification ID
 * @param {string} userId - Authenticated user ID
 * @returns {Promise<object>}
 */
export const deleteNotification = async (notificationId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new BadRequestError('Invalid notification ID format');
  }

  const notification = await Notification.findOne({
    _id: notificationId,
    recipient: userId
  });

  if (!notification) {
    throw new NotFoundError('Notification not found');
  }

  notification.isDeleted = true;
  await notification.save();

  await invalidateUnreadNotificationCountCache(userId);

  return { message: 'Notification deleted successfully' };
};

/**
 * 7. Admin / Helper: Notify an individual user
 */
export const notifyUser = async (userId, payload) => {
  return await dispatchNotificationSafe({
    recipientId: userId,
    ...payload
  });
};

/**
 * 8. Admin / Helper: Notify multiple users concurrently
 */
export const notifyUsers = async (userIds, payload) => {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];
  const promises = userIds.map((id) =>
    dispatchNotificationSafe({
      recipientId: id,
      ...payload
    })
  );
  return await Promise.all(promises);
};

/**
 * 9. Admin / Helper: Notify all users by role
 */
export const notifyRole = async (role, payload) => {
  const users = await User.find({ role, status: 'active' }).select('_id').lean();
  const userIds = users.map((u) => u._id);
  return await notifyUsers(userIds, payload);
};

/**
 * 10. Admin / Helper: Notify account suspended
 */
export const notifyAccountSuspended = async (userId, reason = 'Terms of service violation') => {
  return await dispatchNotificationSafe({
    recipientId: userId,
    type: 'ACCOUNT_SUSPENDED',
    title: 'Account Suspended',
    message: `Your account has been suspended: ${reason}. Please contact support for assistance.`,
    data: { reason },
    priority: 'HIGH',
    eventKey: `account:${userId}:suspended:${Date.now()}`
  });
};

/**
 * 11. Admin / Helper: Notify account reactivated
 */
export const notifyAccountReactivated = async (userId) => {
  return await dispatchNotificationSafe({
    recipientId: userId,
    type: 'ACCOUNT_REACTIVATED',
    title: 'Account Reactivated',
    message: 'Your EV-Share account has been reactivated. You can resume using all services.',
    data: {},
    priority: 'HIGH',
    eventKey: `account:${userId}:reactivated:${Date.now()}`
  });
};

export default {
  createNotification,
  dispatchNotificationSafe,
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  notifyUser,
  notifyUsers,
  notifyRole,
  notifyAccountSuspended,
  notifyAccountReactivated
};
