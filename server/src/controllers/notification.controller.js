import {
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification
} from '../services/notification.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/notifications
 * Get paginated notifications for authenticated user
 */
export const getMyNotificationsHandler = async (req, res, next) => {
  try {
    const result = await getUserNotifications(req.user._id, req.query);
    return sendSuccess(res, 200, 'Notifications retrieved successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notifications/unread-count
 * Get count of unread notifications for authenticated user
 */
export const getUnreadCountHandler = async (req, res, next) => {
  try {
    const unreadCount = await getUnreadNotificationCount(req.user._id);
    return sendSuccess(res, 200, 'Unread notification count retrieved', { unreadCount });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read
 */
export const markAsReadHandler = async (req, res, next) => {
  try {
    const notification = await markNotificationAsRead(req.params.id, req.user._id);
    return sendSuccess(res, 200, 'Notification marked as read', { notification });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/notifications/read-all
 * Mark all unread notifications as read
 */
export const markAllAsReadHandler = async (req, res, next) => {
  try {
    const result = await markAllNotificationsAsRead(req.user._id);
    return sendSuccess(res, 200, 'All notifications marked as read', result);
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/notifications/:id
 * Soft-delete a notification
 */
export const deleteNotificationHandler = async (req, res, next) => {
  try {
    const result = await deleteNotification(req.params.id, req.user._id);
    return sendSuccess(res, 200, 'Notification deleted successfully', result);
  } catch (error) {
    next(error);
  }
};

export default {
  getMyNotificationsHandler,
  getUnreadCountHandler,
  markAsReadHandler,
  markAllAsReadHandler,
  deleteNotificationHandler
};
