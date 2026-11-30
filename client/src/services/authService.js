import apiClient from './apiClient';

let _currentUser = null;

/**
 * Authentication API Service
 * Centralizes all authentication and authorization HTTP calls.
 */
export const authService = {
  /**
   * Return currently authenticated user profile synchronously
   */
  getCurrentUser: () => _currentUser,

  /**
   * Set or update currently cached user profile
   */
  setCurrentUser: (user) => {
    _currentUser = user || null;
    return _currentUser;
  },

  /**
   * Register a new user (Driver or Host)
   */
  register: async (userData) => {
    const response = await apiClient.post('/auth/register', userData);
    const user = response?.data?.user || response?.user || null;
    if (user) _currentUser = user;
    return response;
  },

  /**
   * Log in user with email and password
   */
  login: async (credentials) => {
    const response = await apiClient.post('/auth/login', credentials);
    const user = response?.data?.user || response?.user || null;
    if (user) _currentUser = user;
    return response;
  },

  /**
   * Log out user and clear authentication cookie
   */
  logout: async () => {
    try {
      return await apiClient.post('/auth/logout');
    } finally {
      _currentUser = null;
    }
  },

  /**
   * Retrieve currently authenticated user profile
   */
  getMe: async () => {
    const response = await apiClient.get('/auth/me');
    const user = response?.data?.user || response?.user || null;
    if (user) _currentUser = user;
    return response;
  },

  /**
   * Test RBAC endpoints (used for verification)
   */
  testDriverRole: async () => {
    return await apiClient.get('/auth/role-test/driver');
  },

  testHostRole: async () => {
    return await apiClient.get('/auth/role-test/host');
  },

  testAdminRole: async () => {
    return await apiClient.get('/auth/role-test/admin');
  },

  /**
   * Request password reset OTP for user email
   */
  forgotPassword: async (email) => {
    return await apiClient.post('/auth/forgot-password', { email });
  },

  /**
   * Verify 6-digit OTP and obtain single-use reset ticket
   */
  verifyOtp: async (email, otp) => {
    return await apiClient.post('/auth/verify-otp', { email, otp });
  },

  /**
   * Reset password using token or resetTicket
   */
  resetPassword: async ({ token, resetTicket, password, confirmPassword }) => {
    return await apiClient.post('/auth/reset-password', {
      token: token || resetTicket,
      resetTicket: resetTicket || token,
      password,
      confirmPassword
    });
  }
};

export default authService;
