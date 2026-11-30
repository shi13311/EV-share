import apiClient from './apiClient';

/**
 * Host Portal API Service
 */
export const hostService = {
  /**
   * Fetch authenticated host profile
   */
  getProfile: async () => {
    return await apiClient.get('/host/profile');
  },

  /**
   * Update host profile fields (name, mobile, profileImage)
   */
  updateProfile: async (profileData) => {
    return await apiClient.patch('/host/profile', profileData);
  },

  /**
   * Fetch host dashboard overview metrics
   */
  getDashboardSummary: async () => {
    return await apiClient.get('/host/dashboard/summary');
  },

  /**
   * Fetch all charger listings owned by host
   */
  getChargers: async () => {
    return await apiClient.get('/host/chargers');
  },

  /**
   * Fetch single charger listing by ID
   */
  getChargerById: async (id) => {
    return await apiClient.get(`/host/chargers/${id}`);
  },

  /**
   * Create a new charger listing
   */
  createCharger: async (chargerData) => {
    return await apiClient.post('/host/chargers', chargerData);
  },

  /**
   * Update an existing charger listing
   */
  updateCharger: async (id, updateData) => {
    return await apiClient.patch(`/host/chargers/${id}`, updateData);
  },

  /**
   * Update listing status (ACTIVE <-> UNLISTED)
   */
  updateChargerStatus: async (id, status) => {
    return await apiClient.patch(`/host/chargers/${id}/status`, { status });
  },

  /**
   * Delete a charger listing (soft-delete)
   */
  deleteCharger: async (id) => {
    return await apiClient.delete(`/host/chargers/${id}`);
  },

  /**
   * Fetch host charger availability schedule
   */
  getChargerAvailabilitySchedule: async (id) => {
    return await apiClient.get(`/host/chargers/${id}/availability`);
  },

  /**
   * Update host charger availability schedule
   */
  updateChargerAvailabilitySchedule: async (id, scheduleData) => {
    return await apiClient.patch(`/host/chargers/${id}/availability`, scheduleData);
  },

  /**
   * Fetch host charger date exceptions
   */
  getChargerExceptions: async (id) => {
    return await apiClient.get(`/host/chargers/${id}/availability/exceptions`);
  },

  /**
   * Create or update a date exception
   */
  upsertChargerException: async (id, exceptionData) => {
    return await apiClient.post(`/host/chargers/${id}/availability/exceptions`, exceptionData);
  },

  /**
   * Delete a date exception
   */
  deleteChargerException: async (id, exceptionId) => {
    return await apiClient.delete(`/host/chargers/${id}/availability/exceptions/${exceptionId}`);
  }
};

export default hostService;
