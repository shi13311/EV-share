import * as chargerService from '../services/charger.service.js';
import * as userService from '../services/user.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/host/profile
 * Get authenticated host's profile
 */
export const getHostProfile = async (req, res, next) => {
  try {
    const user = await userService.getProfile(req.user._id);
    return sendSuccess(res, 200, 'Host profile retrieved successfully', { user });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/host/profile
 * Update authenticated host's profile (name, mobile, profileImage)
 */
export const updateHostProfile = async (req, res, next) => {
  try {
    const updatedUser = await userService.updateProfile(req.user._id, req.body);
    return sendSuccess(res, 200, 'Host profile updated successfully', { user: updatedUser });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/host/dashboard/summary
 * Get dashboard overview metrics for authenticated host
 */
export const getHostDashboard = async (req, res, next) => {
  try {
    const summary = await chargerService.getHostDashboardSummary(req.user._id);
    return sendSuccess(res, 200, 'Host dashboard summary retrieved successfully', summary);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/host/chargers
 * Get all charger listings owned by the authenticated host
 */
export const getMyChargers = async (req, res, next) => {
  try {
    const chargers = await chargerService.getHostChargers(req.user._id);
    return sendSuccess(res, 200, 'Host chargers retrieved successfully', { chargers });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/host/chargers/:id
 * Get a specific charger listing owned by the authenticated host
 */
export const getMyChargerById = async (req, res, next) => {
  try {
    const charger = await chargerService.getHostChargerById(req.params.id, req.user._id);
    return sendSuccess(res, 200, 'Charger listing retrieved successfully', { charger });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/host/chargers
 * Create a new charger listing for the authenticated host
 */
export const createCharger = async (req, res, next) => {
  try {
    const charger = await chargerService.createHostCharger(req.user._id, req.body);
    return sendSuccess(res, 201, 'Charger listing created successfully', { charger });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/host/chargers/:id
 * Update an existing charger listing owned by the authenticated host
 */
export const updateCharger = async (req, res, next) => {
  try {
    const charger = await chargerService.updateHostCharger(req.params.id, req.user._id, req.body);
    return sendSuccess(res, 200, 'Charger listing updated successfully', { charger });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/host/chargers/:id/status
 * Update listing status (ACTIVE <-> UNLISTED) for own charger
 */
export const updateChargerStatus = async (req, res, next) => {
  try {
    const charger = await chargerService.updateHostChargerStatus(
      req.params.id,
      req.user._id,
      req.body.status
    );
    return sendSuccess(res, 200, `Charger listing status updated to ${charger.status}`, { charger });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/host/chargers/:id
 * Soft-delete a charger listing owned by the authenticated host
 */
export const deleteCharger = async (req, res, next) => {
  try {
    const result = await chargerService.deleteHostCharger(req.params.id, req.user._id);
    return sendSuccess(res, 200, result.message, { chargerId: result.chargerId });
  } catch (error) {
    next(error);
  }
};
