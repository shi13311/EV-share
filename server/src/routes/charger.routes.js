import { Router } from 'express';
import {
  getNearbyChargers,
  getPublicChargerDetails,
  geocodeLocationHandler
} from '../controllers/discovery.controller.js';
import { getChargerAvailabilityHandler } from '../controllers/availability.controller.js';
import { getChargerReviewsHandler } from '../controllers/review.controller.js';
import { requireAuth, requireRoles } from '../middleware/auth.middleware.js';
import { validateDiscoveryQuery } from '../validators/discovery.validator.js';
import { validateAvailabilityQuery } from '../validators/availability.validator.js';

const router = Router();

// Authentication required for personalized discovery experience
router.use(requireAuth, requireRoles('driver', 'host', 'admin'));

// Nearby & Filtered Discovery endpoints
router.get('/nearby', validateDiscoveryQuery, getNearbyChargers);
router.get('/', validateDiscoveryQuery, getNearbyChargers);

// Geocode location endpoint (must precede /:id)
router.get('/geocode', geocodeLocationHandler);

// Public Charger Details by ID
router.get('/:id', getPublicChargerDetails);

// Public Charger Availability by ID (Date and Duration)
router.get('/:id/availability', validateAvailabilityQuery, getChargerAvailabilityHandler);

// Public Charger Reviews by ID (Module 9)
router.get('/:id/reviews', getChargerReviewsHandler);

export default router;

