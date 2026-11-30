import apiClient from './apiClient';

/**
 * Service for querying backend and infrastructure health status
 */
export const healthService = {
  /**
   * Fetch health and connected services status from backend
   * @returns {Promise<{success: boolean, message: string, services: {api: string, database: string, redis: string}}>}
   */
  getHealth: async () => {
    return await apiClient.get('/health');
  }
};
