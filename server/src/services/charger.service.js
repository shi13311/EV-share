import mongoose from 'mongoose';
import { Charger } from '../models/charger.model.js';
import { AppError } from '../utils/appError.js';
import { logger } from '../utils/logger.js';
import { invalidateChargerDiscoveryCache, invalidateChargerAvailabilityCache } from './cache.service.js';
import { dispatchNotificationSafe } from './notification.service.js';

/**
 * Validate MongoDB ObjectId format
 */
const validateObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid charger ID format', 400);
  }
};

/**
 * Material fields that represent technical or location specifications.
 * Changing any of these on an APPROVED charger will trigger re-verification (status -> PENDING).
 */
export const MATERIAL_SPEC_FIELDS = [
  'address',
  'city',
  'state',
  'postalCode',
  'location',
  'chargerType',
  'connectorType',
  'powerOutput',
  'chargingSpeed'
];

/**
 * Get all charger listings owned by the authenticated host (excluding soft-deleted)
 */
export const getHostChargers = async (hostId) => {
  return await Charger.find({ host: hostId, status: { $ne: 'DELETED' } }).sort({ createdAt: -1 });
};

/**
 * Get a specific charger listing owned by the authenticated host.
 * Strictly checks host ownership to prevent horizontal privilege escalation.
 */
export const getHostChargerById = async (chargerId, hostId) => {
  validateObjectId(chargerId);

  const charger = await Charger.findOne({
    _id: chargerId,
    host: hostId,
    status: { $ne: 'DELETED' }
  });

  if (!charger) {
    throw new AppError('Charger listing not found', 404);
  }

  return charger;
};

/**
 * Create a new charger listing for the authenticated host.
 * Strictly sets host = authenticated user, verificationStatus = PENDING, status = INACTIVE.
 */
export const createHostCharger = async (hostId, chargerData) => {
  const charger = await Charger.create({
    ...chargerData,
    host: hostId,
    status: 'INACTIVE',
    verificationStatus: 'PENDING'
  });

  logger.info(`Host [${hostId}] created charger listing [${charger._id}] - Status: INACTIVE, Verification: PENDING`);
  await invalidateChargerDiscoveryCache();
  return charger;
};

/**
 * Update an existing charger listing owned by the host.
 * Enforces ownership, disallows modifying protected fields, and triggers re-verification
 * (verificationStatus -> PENDING) if material technical or location specifications are modified.
 */
export const updateHostCharger = async (chargerId, hostId, updateData) => {
  validateObjectId(chargerId);

  const charger = await Charger.findOne({
    _id: chargerId,
    host: hostId,
    status: { $ne: 'DELETED' }
  });

  if (!charger) {
    throw new AppError('Charger listing not found', 404);
  }

  let materialChanged = false;

  // Check if any material specification changed
  for (const field of MATERIAL_SPEC_FIELDS) {
    if (updateData[field] !== undefined) {
      if (field === 'location' && updateData.location?.coordinates) {
        const [newLng, newLat] = updateData.location.coordinates;
        const [curLng, curLat] = charger.location.coordinates;
        if (newLng !== curLng || newLat !== curLat) {
          materialChanged = true;
          break;
        }
      } else if (updateData[field] !== charger[field]) {
        materialChanged = true;
        break;
      }
    }
  }

  // RE-VERIFICATION RULE:
  // If charger was previously APPROVED and material specifications change,
  // reset verification to PENDING and deactivate charger to protect drivers.
  if (materialChanged && charger.verificationStatus === 'APPROVED') {
    charger.verificationStatus = 'PENDING';
    if (charger.status === 'ACTIVE') {
      charger.status = 'INACTIVE';
    }
    logger.info(`Charger [${charger._id}] material specs updated - Reset verificationStatus to PENDING and status to INACTIVE`);
  }

  // Apply updates to permitted fields
  if (updateData.title) charger.title = updateData.title;
  if (updateData.description !== undefined) charger.description = updateData.description;
  if (updateData.address) charger.address = updateData.address;
  if (updateData.city) charger.city = updateData.city;
  if (updateData.state) charger.state = updateData.state;
  if (updateData.postalCode) charger.postalCode = updateData.postalCode;
  if (updateData.country) charger.country = updateData.country;
  if (updateData.location) charger.location = updateData.location;
  if (updateData.chargerType) charger.chargerType = updateData.chargerType;
  if (updateData.connectorType) charger.connectorType = updateData.connectorType;
  if (updateData.powerOutput !== undefined) charger.powerOutput = updateData.powerOutput;
  if (updateData.chargingSpeed) charger.chargingSpeed = updateData.chargingSpeed;
  if (updateData.pricing) charger.pricing = { ...charger.pricing.toObject(), ...updateData.pricing };
  if (updateData.amenities !== undefined) charger.amenities = updateData.amenities;
  if (updateData.images !== undefined) charger.images = updateData.images;

  await charger.save();
  await invalidateChargerDiscoveryCache();
  await invalidateChargerAvailabilityCache(chargerId);
  return charger;
};

/**
 * Update the listing lifecycle status of own charger (e.g., ACTIVE <-> UNLISTED).
 * CRITICAL RULE: A charger can only be made ACTIVE if verificationStatus === 'APPROVED'.
 */
export const updateHostChargerStatus = async (chargerId, hostId, newStatus) => {
  validateObjectId(chargerId);

  const charger = await Charger.findOne({
    _id: chargerId,
    host: hostId,
    status: { $ne: 'DELETED' }
  });

  if (!charger) {
    throw new AppError('Charger listing not found', 404);
  }

  // Status can only transition to ACTIVE if verified and approved by admin
  if (newStatus === 'ACTIVE' && charger.verificationStatus !== 'APPROVED') {
    throw new AppError(
      `Cannot activate charger listing: Current verification status is '${charger.verificationStatus}'. Only APPROVED chargers can be activated.`,
      400
    );
  }

  charger.status = newStatus;
  await charger.save();
  await invalidateChargerDiscoveryCache();
  await invalidateChargerAvailabilityCache(chargerId);

  if (newStatus === 'UNLISTED') {
    await dispatchNotificationSafe({
      recipientId: hostId,
      type: 'CHARGER_UNLISTED',
      title: 'Charger Unlisted',
      message: `Your charger "${charger.title}" has been unlisted and will not appear in public discovery.`,
      data: { chargerId: charger._id },
      priority: 'LOW',
      eventKey: `charger:${charger._id}:unlisted:${Date.now()}`
    });
  }

  logger.info(`Host [${hostId}] updated charger [${charger._id}] status to [${newStatus}]`);
  return charger;
};

/**
 * Soft-delete a charger listing owned by the host.
 * Soft deletion preserves historical records for upcoming booking/billing audits.
 */
export const deleteHostCharger = async (chargerId, hostId) => {
  validateObjectId(chargerId);

  const charger = await Charger.findOne({
    _id: chargerId,
    host: hostId,
    status: { $ne: 'DELETED' }
  });

  if (!charger) {
    throw new AppError('Charger listing not found', 404);
  }

  charger.status = 'DELETED';
  await charger.save();
  await invalidateChargerDiscoveryCache();
  await invalidateChargerAvailabilityCache(chargerId);

  logger.info(`Host [${hostId}] soft-deleted charger listing [${charger._id}]`);
  return { message: 'Charger listing deleted successfully', chargerId };
};

/**
 * Get dashboard metrics summary for the authenticated host
 */
export const getHostDashboardSummary = async (hostId) => {
  const [total, active, pending, unlisted, recentChargers] = await Promise.all([
    Charger.countDocuments({ host: hostId, status: { $ne: 'DELETED' } }),
    Charger.countDocuments({ host: hostId, status: 'ACTIVE' }),
    Charger.countDocuments({ host: hostId, verificationStatus: 'PENDING', status: { $ne: 'DELETED' } }),
    Charger.countDocuments({ host: hostId, status: 'UNLISTED' }),
    Charger.find({ host: hostId, status: { $ne: 'DELETED' } })
      .sort({ createdAt: -1 })
      .limit(5)
  ]);

  return {
    totalChargers: total,
    activeChargers: active,
    pendingChargers: pending,
    unlistedChargers: unlisted,
    recentChargers
  };
};

/**
 * Dispatch CHARGER_APPROVED notification to Host
 *
 * @param {string} chargerId - Charger ID
 */
export const notifyChargerApproved = async (chargerId) => {
  const charger = await Charger.findById(chargerId);
  if (!charger) return;
  return await dispatchNotificationSafe({
    recipientId: charger.host,
    type: 'CHARGER_APPROVED',
    title: 'Charger Approved',
    message: `Your charger "${charger.title}" has been approved by admin and is now active for bookings!`,
    data: { chargerId: charger._id },
    priority: 'HIGH',
    eventKey: `charger:${charger._id}:approved`
  });
};

/**
 * Dispatch CHARGER_REJECTED notification to Host
 *
 * @param {string} chargerId - Charger ID
 * @param {string} [reason] - Rejection reason
 */
export const notifyChargerRejected = async (chargerId, reason = 'Did not meet listing criteria') => {
  const charger = await Charger.findById(chargerId);
  if (!charger) return;
  return await dispatchNotificationSafe({
    recipientId: charger.host,
    type: 'CHARGER_REJECTED',
    title: 'Charger Rejected',
    message: `Your charger "${charger.title}" listing was rejected: ${reason}`,
    data: { chargerId: charger._id, reason },
    priority: 'HIGH',
    eventKey: `charger:${charger._id}:rejected:${Date.now()}`
  });
};
