import apiClient from './apiClient';

/**
 * Payment & Pricing API Service (Module 8)
 */
export const paymentService = {
  /**
   * Helper to dynamically load Razorpay checkout script
   * @returns {Promise<boolean>}
   */
  loadRazorpayScript: () => {
    return new Promise((resolve) => {
      if (window.Razorpay) {
        return resolve(true);
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  },

  /**
   * Retrieve payment gateway configuration and supported methods
   */
  getConfig: async () => {
    return await apiClient.get('/payments/config');
  },

  /**
   * Create a payment order for a confirmed booking
   *
   * @param {string} bookingId
   * @param {string} [method] - 'UPI' | 'CARD' | 'NETBANKING' | 'PAY_ON_ARRIVAL'
   */
  createOrder: async (bookingId, method) => {
    return await apiClient.post('/payments/create-order', { bookingId, method });
  },

  /**
   * Verify completed payment signature
   *
   * @param {object} verificationData - { paymentId, bookingId, providerOrderId, providerPaymentId, providerSignature }
   */
  verifyPayment: async (verificationData) => {
    return await apiClient.post('/payments/verify', verificationData);
  },

  /**
   * Retrieve driver's payment transaction history
   *
   * @param {object} [params] - { page, limit, status }
   */
  getMyPayments: async (params = {}) => {
    return await apiClient.get('/payments/my', { params });
  },

  /**
   * Retrieve details for a specific payment
   *
   * @param {string} id - Payment ID
   */
  getPaymentById: async (id) => {
    return await apiClient.get(`/payments/${id}`);
  }
};

export default paymentService;
