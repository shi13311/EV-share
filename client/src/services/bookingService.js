import apiClient from './apiClient';

/**
 * Booking & Reservation API Service (Module 7)
 */
export const bookingService = {
  /**
   * Reserve an available charging slot
   *
   * @param {object} bookingData - { chargerId, vehicleId, date, startTime, endTime }
   */
  createBooking: async (bookingData) => {
    return await apiClient.post('/bookings', bookingData);
  },

  /**
   * Retrieve bookings of the authenticated driver
   *
   * @param {object} [params] - { page, limit, status, upcoming, past }
   */
  getMyBookings: async (params = {}) => {
    return await apiClient.get('/bookings/my', { params });
  },

  /**
   * Retrieve specific booking details
   *
   * @param {string} id - Booking ID
   */
  getBookingDetails: async (id) => {
    return await apiClient.get(`/bookings/${id}`);
  },

  /**
   * Cancel an eligible booking
   *
   * @param {string} id - Booking ID
   * @param {object} [data] - { reason }
   */
  cancelBooking: async (id, data = {}) => {
    return await apiClient.patch(`/bookings/${id}/cancel`, data);
  },

  /**
   * Retrieve bookings for chargers owned by the authenticated host
   *
   * @param {object} [params] - { page, limit, charger, status, date, upcoming, past }
   */
  getHostBookings: async (params = {}) => {
    return await apiClient.get('/host/bookings', { params });
  },

  /**
   * Retrieve host booking details
   *
   * @param {string} id - Booking ID
   */
  getHostBookingDetails: async (id) => {
    return await apiClient.get(`/host/bookings/${id}`);
  }
};

export default bookingService;
