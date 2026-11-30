import {
  getDriverVehicles,
  getDriverVehicleById,
  createDriverVehicle,
  updateDriverVehicle,
  deleteDriverVehicle,
  setDriverPrimaryVehicle
} from '../services/vehicle.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/vehicles
 * Get all vehicles of the authenticated driver
 */
export const getMyVehicles = async (req, res, next) => {
  try {
    const vehicles = await getDriverVehicles(req.user._id);
    return sendSuccess(res, 200, 'Vehicles retrieved successfully', { vehicles });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/vehicles/:id
 * Get a specific vehicle belonging to the authenticated driver
 */
export const getMyVehicleById = async (req, res, next) => {
  try {
    const vehicle = await getDriverVehicleById(req.params.id, req.user._id);
    return sendSuccess(res, 200, 'Vehicle retrieved successfully', { vehicle });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/vehicles
 * Create a new vehicle for the authenticated driver
 */
export const createVehicle = async (req, res, next) => {
  try {
    const vehicle = await createDriverVehicle(req.user._id, req.body);
    return sendSuccess(res, 201, 'Vehicle added successfully', { vehicle });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/vehicles/:id
 * Update an existing vehicle belonging to the authenticated driver
 */
export const updateVehicle = async (req, res, next) => {
  try {
    const vehicle = await updateDriverVehicle(req.params.id, req.user._id, req.body);
    return sendSuccess(res, 200, 'Vehicle updated successfully', { vehicle });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/vehicles/:id
 * Delete a vehicle belonging to the authenticated driver
 */
export const deleteVehicle = async (req, res, next) => {
  try {
    const result = await deleteDriverVehicle(req.params.id, req.user._id);
    return sendSuccess(res, 200, result.message, { wasPrimary: result.wasPrimary });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/vehicles/:id/primary
 * Set a vehicle as the primary vehicle for the driver
 */
export const setPrimaryVehicle = async (req, res, next) => {
  try {
    const vehicle = await setDriverPrimaryVehicle(req.params.id, req.user._id);
    return sendSuccess(res, 200, 'Primary vehicle updated successfully', { vehicle });
  } catch (error) {
    next(error);
  }
};
