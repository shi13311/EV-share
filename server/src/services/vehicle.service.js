import mongoose from 'mongoose';
import { Vehicle } from '../models/vehicle.model.js';
import { AppError } from '../utils/appError.js';

/**
 * Validate MongoDB ObjectId format
 */
const validateObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid vehicle ID format', 400);
  }
};

/**
 * Get all vehicles belonging to the authenticated driver
 */
export const getDriverVehicles = async (userId) => {
  return await Vehicle.find({ user: userId }).sort({ isPrimary: -1, createdAt: -1 });
};

/**
 * Get a specific vehicle by ID, ensuring strict owner verification
 */
export const getDriverVehicleById = async (vehicleId, userId) => {
  validateObjectId(vehicleId);

  // Strictly enforce user ownership in query to prevent horizontal privilege escalation
  const vehicle = await Vehicle.findOne({ _id: vehicleId, user: userId });
  if (!vehicle) {
    throw new AppError('Vehicle not found', 404);
  }

  return vehicle;
};

/**
 * Create a new vehicle for the authenticated driver
 */
export const createDriverVehicle = async (userId, vehicleData) => {
  // Check for duplicate registration number for this user
  const existingVehicle = await Vehicle.findOne({
    user: userId,
    registrationNumber: vehicleData.registrationNumber
  });

  if (existingVehicle) {
    throw new AppError(
      `A vehicle with registration number '${vehicleData.registrationNumber}' is already registered to your account`,
      409
    );
  }

  // Count existing vehicles for this driver
  const totalVehicles = await Vehicle.countDocuments({ user: userId });

  // Primary vehicle logic: If first vehicle or explicitly requested, set as primary
  let makePrimary = totalVehicles === 0 || Boolean(vehicleData.isPrimary);

  if (makePrimary && totalVehicles > 0) {
    // Unset primary flag on any existing vehicles
    await Vehicle.updateMany({ user: userId }, { isPrimary: false });
  }

  const vehicle = await Vehicle.create({
    ...vehicleData,
    user: userId,
    isPrimary: makePrimary
  });

  return vehicle;
};

/**
 * Update a vehicle, strictly enforcing ownership
 */
export const updateDriverVehicle = async (vehicleId, userId, updateData) => {
  validateObjectId(vehicleId);

  // Check ownership
  const vehicle = await Vehicle.findOne({ _id: vehicleId, user: userId });
  if (!vehicle) {
    throw new AppError('Vehicle not found', 404);
  }

  // If registration number is changing, verify no collision with user's other vehicles
  if (updateData.registrationNumber && updateData.registrationNumber !== vehicle.registrationNumber) {
    const existing = await Vehicle.findOne({
      user: userId,
      registrationNumber: updateData.registrationNumber,
      _id: { $ne: vehicleId }
    });
    if (existing) {
      throw new AppError(
        `A vehicle with registration number '${updateData.registrationNumber}' is already registered to your account`,
        409
      );
    }
    vehicle.registrationNumber = updateData.registrationNumber;
  }

  // Handle isPrimary change if requested
  if (updateData.isPrimary === true && !vehicle.isPrimary) {
    await Vehicle.updateMany({ user: userId, _id: { $ne: vehicleId } }, { isPrimary: false });
    vehicle.isPrimary = true;
  }

  // Update modifiable fields
  if (updateData.make) vehicle.make = updateData.make;
  if (updateData.model) vehicle.model = updateData.model;
  if (updateData.variant !== undefined) vehicle.variant = updateData.variant;
  if (updateData.batteryCapacity !== undefined) vehicle.batteryCapacity = updateData.batteryCapacity;
  if (updateData.connectorType) vehicle.connectorType = updateData.connectorType;
  if (updateData.chargingType) vehicle.chargingType = updateData.chargingType;
  if (updateData.year !== undefined) vehicle.year = updateData.year;
  if (updateData.image !== undefined) vehicle.image = updateData.image;

  await vehicle.save();
  return vehicle;
};

/**
 * Delete a driver vehicle and handle primary vehicle re-assignment
 */
export const deleteDriverVehicle = async (vehicleId, userId) => {
  validateObjectId(vehicleId);

  // Verify ownership
  const vehicle = await Vehicle.findOne({ _id: vehicleId, user: userId });
  if (!vehicle) {
    throw new AppError('Vehicle not found', 404);
  }

  const wasPrimary = vehicle.isPrimary;
  await vehicle.deleteOne();

  // If deleted vehicle was primary, promote another remaining vehicle to primary
  if (wasPrimary) {
    const nextVehicle = await Vehicle.findOne({ user: userId }).sort({ createdAt: -1 });
    if (nextVehicle) {
      nextVehicle.isPrimary = true;
      await nextVehicle.save();
    }
  }

  return { message: 'Vehicle deleted successfully', wasPrimary };
};

/**
 * Set a selected vehicle as the primary vehicle for the driver
 */
export const setDriverPrimaryVehicle = async (vehicleId, userId) => {
  validateObjectId(vehicleId);

  // Verify ownership
  const vehicle = await Vehicle.findOne({ _id: vehicleId, user: userId });
  if (!vehicle) {
    throw new AppError('Vehicle not found', 404);
  }

  // Atomically unset primary flag for all other vehicles of this driver
  await Vehicle.updateMany({ user: userId, _id: { $ne: vehicleId } }, { isPrimary: false });

  // Set selected vehicle as primary
  vehicle.isPrimary = true;
  await vehicle.save();

  return vehicle;
};
