import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  getMyNotificationsHandler,
  getUnreadCountHandler,
  markAsReadHandler,
  markAllAsReadHandler,
  deleteNotificationHandler
} from '../controllers/notification.controller.js';
import {
  validateNotificationQuery,
  validateNotificationId
} from '../validators/notification.validator.js';

const router = Router();

// All notification endpoints require authenticated user session
router.use(requireAuth);

/**
 * @route   GET /api/notifications
 * @desc    Get paginated notifications for authenticated user
 * @access  Private
 */
router.get('/', validateNotificationQuery, getMyNotificationsHandler);

/**
 * @route   GET /api/notifications/unread-count
 * @desc    Get unread notification count
 * @access  Private
 */
router.get('/unread-count', getUnreadCountHandler);

/**
 * @route   PATCH /api/notifications/read-all
 * @desc    Mark all unread notifications as read
 * @access  Private
 */
router.patch('/read-all', markAllAsReadHandler);

/**
 * @route   PATCH /api/notifications/:id/read
 * @desc    Mark a specific notification as read
 * @access  Private
 */
router.patch('/:id/read', validateNotificationId, markAsReadHandler);

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Soft-delete a notification
 * @access  Private
 */
router.delete('/:id', validateNotificationId, deleteNotificationHandler);

export default router;
