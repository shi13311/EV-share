import apiClient from './apiClient';

/**
 * Review, Rating & Report API Service (Module 9)
 */
export const reviewService = {
  /**
   * Driver submits a review for a completed booking
   * @param {object} reviewData - { bookingId, rating, title, comment }
   */
  createReview: async (reviewData) => {
    return await apiClient.post('/reviews', reviewData);
  },

  /**
   * Driver edits their own review
   * @param {string} id - Review ID
   * @param {object} reviewData - { rating, title, comment }
   */
  updateReview: async (id, reviewData) => {
    return await apiClient.patch(`/reviews/${id}`, reviewData);
  },

  /**
   * Driver or Admin deletes a review
   * @param {string} id - Review ID
   */
  deleteReview: async (id) => {
    return await apiClient.delete(`/reviews/${id}`);
  },

  /**
   * Host posts a reply to a review
   * @param {string} id - Review ID
   * @param {object} replyData - { reply }
   */
  addHostReply: async (id, replyData) => {
    return await apiClient.post(`/reviews/${id}/reply`, replyData);
  },

  /**
   * Host edits their existing reply
   * @param {string} id - Review ID
   * @param {object} replyData - { reply }
   */
  updateHostReply: async (id, replyData) => {
    return await apiClient.patch(`/reviews/${id}/reply`, replyData);
  },

  /**
   * Public endpoint to fetch reviews and rating summary for a charger
   * @param {string} chargerId
   * @param {object} [params] - { page, limit, sort }
   */
  getChargerReviews: async (chargerId, params = {}) => {
    return await apiClient.get(`/chargers/${chargerId}/reviews`, { params });
  },

  /**
   * Driver retrieves their own submitted reviews
   * @param {object} [params] - { page, limit }
   */
  getMyReviews: async (params = {}) => {
    return await apiClient.get('/reviews/my', { params });
  },

  /**
   * Host retrieves reviews for their chargers
   * @param {object} [params] - { page, limit, chargerId }
   */
  getHostReviews: async (params = {}) => {
    return await apiClient.get('/host/reviews', { params });
  },

  /**
   * Report an inappropriate review
   * @param {string} id - Review ID
   * @param {object} reportData - { reason, description }
   */
  reportReview: async (id, reportData) => {
    return await apiClient.post(`/reviews/${id}/report`, reportData);
  }
};

export default reviewService;
