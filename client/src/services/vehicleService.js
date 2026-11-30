import apiClient from './apiClient';

/**
 * Driver Vehicle API Service
 */
export const vehicleService = {
  /**
   * Get all vehicles belonging to the authenticated driver
   */
  getVehicles: async () => {
    return await apiClient.get('/vehicles');
  },

  /**
   * Get a specific vehicle by ID
   */
  getVehicleById: async (id) => {
    return await apiClient.get(`/vehicles/${id}`);
  },

  /**
   * Create a new vehicle for the authenticated driver
   */
  createVehicle: async (vehicleData) => {
    return await apiClient.post('/vehicles', vehicleData);
  },

  /**
   * Update an existing vehicle
   */
  updateVehicle: async (id, vehicleData) => {
    return await apiClient.patch(`/vehicles/${id}`, vehicleData);
  },

  /**
   * Delete a vehicle
   */
  deleteVehicle: async (id) => {
    return await apiClient.delete(`/vehicles/${id}`);
  },

  /**
   * Set a vehicle as the primary vehicle
   */
  setPrimaryVehicle: async (id) => {
    return await apiClient.patch(`/vehicles/${id}/primary`);
  }
};

export default vehicleService;
