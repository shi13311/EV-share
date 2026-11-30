import apiClient from './apiClient';

/**
 * Notification Service
 * Client wrapper for authenticated notification APIs
 */
export const notificationService = {
  /**
   * Get paginated notifications for the authenticated user
   *
   * @param {object} params
   * @param {number} [params.page=1]
   * @param {number} [params.limit=20]
   * @param {boolean} [params.unreadOnly=false]
   * @returns {Promise<object>} { notifications, pagination, unreadCount }
   */
  getNotifications: async ({ page = 1, limit = 20, unreadOnly = false } = {}) => {
    const params = new URLSearchParams();
    if (page) params.append('page', page);
    if (limit) params.append('limit', limit);
    if (unreadOnly) params.append('unreadOnly', 'true');

    const response = await apiClient.get(`/notifications?${params.toString()}`);
    return response.data;
  },

  /**
   * Get unread notification count
   *
   * @returns {Promise<number>} unreadCount
   */
  getUnreadCount: async () => {
    const response = await apiClient.get('/notifications/unread-count');
    return response.data?.unreadCount || 0;
  },

  /**
   * Mark a single notification as read
   *
   * @param {string} notificationId
   * @returns {Promise<object>} Updated notification
   */
  markAsRead: async (notificationId) => {
    const response = await apiClient.patch(`/notifications/${notificationId}/read`);
    return response.data?.notification;
  },

  /**
   * Mark all unread notifications as read
   *
   * @returns {Promise<object>} { updatedCount }
   */
  markAllAsRead: async () => {
    const response = await apiClient.patch('/notifications/read-all');
    return response.data;
  },

  /**
   * Soft-delete a notification
   *
   * @param {string} notificationId
   * @returns {Promise<object>}
   */
  deleteNotification: async (notificationId) => {
    const response = await apiClient.delete(`/notifications/${notificationId}`);
    return response.data;
  }
};

export default notificationService;
