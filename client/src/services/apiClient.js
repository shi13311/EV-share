import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';

/**
 * Central Axios instance for all application HTTP communications.
 * Configured with credentials enabled to seamlessly transmit secure HttpOnly session cookies.
 */
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true, // Crucial for receiving and sending HttpOnly authentication cookies
  headers: {
    'Content-Type': 'application/json'
  }
});

// Response interceptor: Normalizes server response and standardizes error structure
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const customError = {
      message: error.response?.data?.message || error.message || 'Network request failed',
      status: error.response?.status || 500,
      data: error.response?.data || null
    };
    return Promise.reject(customError);
  }
);

export default apiClient;
