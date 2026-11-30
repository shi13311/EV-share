import { Router } from 'express';
import { getMyProfile, updateMyProfile } from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateUpdateProfile } from '../validators/user.validator.js';

const router = Router();

// Profile endpoints require authentication
router.use(requireAuth);

router.get('/profile', getMyProfile);
router.patch('/profile', validateUpdateProfile, updateMyProfile);

export default router;
