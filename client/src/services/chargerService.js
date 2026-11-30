import apiClient from './apiClient';

/**
 * Driver Charger Discovery API Service
 */
export const chargerService = {
  /**
   * Search for nearby and filtered chargers
   *
   * @param {object} params - Query parameters (latitude, longitude, radius, city, search, etc.)
   */
  getNearbyChargers: async (params = {}) => {
    return await apiClient.get('/chargers/nearby', { params });
  },

  /**
   * Get public details of an active, approved charger listing
   *
   * @param {string} id - Charger ID
   * @param {object} coords - Optional driver coords { latitude, longitude } for distance calculation
   */
  getPublicChargerDetails: async (id, coords = null) => {
    const params = {};
    if (coords?.latitude !== undefined && coords?.longitude !== undefined) {
      params.latitude = coords.latitude;
      params.longitude = coords.longitude;
    }
    return await apiClient.get(`/chargers/${id}`, { params });
  },

  /**
   * Get public availability slots for a charger on a specific date and duration
   *
   * @param {string} id - Charger ID
   * @param {string} date - Date in YYYY-MM-DD
   * @param {number} [duration=60] - Requested duration in minutes
   */
  getChargerAvailability: async (id, date, duration = 60) => {
    return await apiClient.get(`/chargers/${id}/availability`, {
      params: { date, duration }
    });
  },

  /**
   * Resolve an address, city, or area to geographical coordinates
   *
   * @param {string} address - Freeform address, city, or area
   */
  geocodeLocation: async (address) => {
    return await apiClient.get('/chargers/geocode', {
      params: { address }
    });
  }
};

export default chargerService;
