import apiClient from './apiClient';

/**
 * User Profile API Service
 */
export const userService = {
  /**
   * Fetch current authenticated user profile
   */
  getProfile: async () => {
    return await apiClient.get('/users/profile');
  },

  /**
   * Update profile fields (name, mobile, profileImage)
   */
  updateProfile: async (profileData) => {
    return await apiClient.patch('/users/profile', profileData);
  }
};

export default userService;
