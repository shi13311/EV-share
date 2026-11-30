import { User } from '../models/user.model.js';
import { AppError } from '../utils/appError.js';
import { normalizeMobile } from '../validators/auth.validator.js';

/**
 * Get profile of authenticated user
 */
export const getProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User profile not found', 404);
  }
  return user;
};

/**
 * Update allowed fields of authenticated user profile
 */
export const updateProfile = async (userId, updateData) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User profile not found', 404);
  }

  // Check mobile number collision with other users
  if (updateData.mobile) {
    const canonicalMobile = normalizeMobile(updateData.mobile);
    if (canonicalMobile !== user.mobile) {
      const mobileExists = await User.findOne({
        mobile: canonicalMobile,
        _id: { $ne: userId }
      });
      if (mobileExists) {
        throw new AppError('An account with this mobile number already exists', 409);
      }
      user.mobile = canonicalMobile;
    }
  }

  if (updateData.name) {
    user.name = updateData.name;
  }

  if (updateData.profileImage !== undefined) {
    user.profileImage = updateData.profileImage;
  }

  // Save changes
  await user.save();
  return user;
};
