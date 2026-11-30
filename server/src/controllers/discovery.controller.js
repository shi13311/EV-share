import { discoverChargers, getPublicChargerById } from '../services/discovery.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/chargers/nearby
 * Search and discover chargers with geospatial distance, filters, sorting, and pagination
 */
export const getNearbyChargers = async (req, res, next) => {
  try {
    const result = await discoverChargers(req.query);
    return res.status(200).json({
      success: true,
      message: 'Chargers retrieved successfully',
      data: result.chargers,
      pagination: result.pagination,
      searchLocation: result.searchLocation
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/chargers/:id
 * Retrieve public details of an active, approved charger listing
 */
export const getPublicChargerDetails = async (req, res, next) => {
  try {
    const userCoords =
      req.query.latitude !== undefined && req.query.longitude !== undefined
        ? { latitude: req.query.latitude, longitude: req.query.longitude }
        : null;

    const charger = await getPublicChargerById(req.params.id, userCoords);
    return sendSuccess(res, 200, 'Charger details retrieved successfully', { charger });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/chargers/geocode
 * Resolve freeform address, city, or landmark to geographic coordinates
 */
export const geocodeLocationHandler = async (req, res, next) => {
  try {
    const searchTarget = req.query.address || req.query.query || req.query.location;
    if (!searchTarget || typeof searchTarget !== 'string' || !searchTarget.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Address or query parameter is required for geocoding'
      });
    }

    const { geocodeAddress } = await import('../services/geocoding.service.js');
    const result = await geocodeAddress(searchTarget.trim());

    if (!result) {
      return res.status(404).json({
        success: false,
        message: `Could not resolve location '${searchTarget.trim()}'. Please verify the name or search by city.`
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Location geocoded successfully',
      data: result
    });
  } catch (error) {
    next(error);
  }
};
