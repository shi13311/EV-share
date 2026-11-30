import apiClient from './apiClient';

export const adminService = {
  // 1. Dashboard KPI Metrics
  getMetrics: async (params = {}) => {
    return await apiClient.get('/admin/metrics', { params });
  },

  // 2. User Management
  getUsers: async (params = {}) => {
    return await apiClient.get('/admin/users', { params });
  },

  getUserDetails: async (userId) => {
    return await apiClient.get(`/admin/users/${userId}`);
  },

  suspendUser: async (userId, reason) => {
    return await apiClient.patch(`/admin/users/${userId}/suspend`, { reason });
  },

  reactivateUser: async (userId) => {
    return await apiClient.patch(`/admin/users/${userId}/reactivate`);
  },

  // 3. Charger Management
  getChargers: async (params = {}) => {
    return await apiClient.get('/admin/chargers', { params });
  },

  getChargerDetails: async (chargerId) => {
    return await apiClient.get(`/admin/chargers/${chargerId}`);
  },

  approveCharger: async (chargerId) => {
    return await apiClient.patch(`/admin/chargers/${chargerId}/approve`);
  },

  rejectCharger: async (chargerId, reason) => {
    return await apiClient.patch(`/admin/chargers/${chargerId}/reject`, { reason });
  },

  unlistCharger: async (chargerId, reason) => {
    return await apiClient.patch(`/admin/chargers/${chargerId}/unlist`, { reason });
  },

  listCharger: async (chargerId) => {
    return await apiClient.patch(`/admin/chargers/${chargerId}/list`);
  },

  // 4. Bookings Management
  getBookings: async (params = {}) => {
    return await apiClient.get('/admin/bookings', { params });
  },

  getBookingDetails: async (bookingId) => {
    return await apiClient.get(`/admin/bookings/${bookingId}`);
  },

  cancelBooking: async (bookingId, reason) => {
    return await apiClient.patch(`/admin/bookings/${bookingId}/cancel`, { reason });
  },

  // 5. Payments & Refunds
  getPayments: async (params = {}) => {
    return await apiClient.get('/admin/payments', { params });
  },

  getPaymentDetails: async (paymentId) => {
    return await apiClient.get(`/admin/payments/${paymentId}`);
  },

  refundPayment: async (paymentId, payload) => {
    return await apiClient.post(`/admin/payments/${paymentId}/refund`, payload);
  },

  // 6. Reviews & Reports Moderation
  getReviews: async (params = {}) => {
    return await apiClient.get('/admin/reviews', { params });
  },

  moderateReview: async (reviewId, status, reason) => {
    return await apiClient.patch(`/admin/reviews/${reviewId}/moderate`, { status, reason });
  },

  getReports: async (params = {}) => {
    return await apiClient.get('/admin/reports', { params });
  },

  resolveReport: async (reportId, payload) => {
    return await apiClient.patch(`/admin/reports/${reportId}/resolve`, payload);
  },

  dismissReport: async (reportId, note) => {
    return await apiClient.patch(`/admin/reports/${reportId}/dismiss`, { note });
  },

  // 7. Audit Logs
  getAuditLogs: async (params = {}) => {
    return await apiClient.get('/admin/audit-logs', { params });
  },

  // 8. Broadcast In-App Notifications
  broadcastNotification: async (payload) => {
    return await apiClient.post('/admin/broadcast', payload);
  }
};

export default adminService;
