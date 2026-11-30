import { getProfile, updateProfile } from '../services/user.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/users/profile
 * Return authenticated user's profile
 */
export const getMyProfile = async (req, res, next) => {
  try {
    const user = await getProfile(req.user._id);
    return sendSuccess(res, 200, 'Profile retrieved successfully', { user });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/users/profile
 * Update authenticated user's profile (name, mobile, profileImage)
 */
export const updateMyProfile = async (req, res, next) => {
  try {
    const updatedUser = await updateProfile(req.user._id, req.body);
    return sendSuccess(res, 200, 'Profile updated successfully', { user: updatedUser });
  } catch (error) {
    next(error);
  }
};
