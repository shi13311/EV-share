import mongoose from 'mongoose';
import {
  Booking,
  Charger,
  Vehicle,
  User,
  ChargerSchedule,
  AvailabilityException,
  generateBookingCode
} from '../models/index.js';
import {
  timeToMinutes,
  minutesToTime,
  getDayOfWeekForDate,
  getChargerLocalNow,
  convertLocalToUTC
} from './availability.service.js';
import {
  buildBookingLockKey,
  acquireBookingLock,
  releaseLock
} from './lock.service.js';
import { calculateBookingPrice } from './pricing.service.js';
import { invalidateChargerAvailabilityCache } from './cache.service.js';
import { dispatchNotificationSafe } from './notification.service.js';
import { config } from '../config/env.js';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
  ConflictError,
  AppError
} from '../utils/appError.js';
import { logger } from '../utils/logger.js';

/**
 * Automatically update a booking's status to COMPLETED if its scheduled charging window has elapsed
 *
 * @param {object} booking - Mongoose Booking document
 * @returns {Promise<object>}
 */
export const updateBookingStatusIfNeeded = async (booking) => {
  if (!booking) return booking;

  if (booking.status === 'CONFIRMED' && new Date(booking.endAt) < new Date()) {
    booking.status = 'COMPLETED';
    await booking.save();

    await dispatchNotificationSafe({
      recipientId: booking.driver,
      type: 'BOOKING_COMPLETED',
      title: 'Charging Session Completed',
      message: 'Your charging session has completed. Please leave a review to share your experience!',
      data: {
        bookingId: booking._id,
        chargerId: booking.charger
      },
      priority: 'LOW',
      eventKey: `booking:${booking._id}:completed:driver`
    });
  }
  return booking;
};

/**
 * Batch update any expired CONFIRMED bookings matching a filter
 */
const batchCompletePastBookings = async (filter = {}) => {
  try {
    await Booking.updateMany(
      {
        ...filter,
        status: 'CONFIRMED',
        endAt: { $lt: new Date() }
      },
      {
        $set: { status: 'COMPLETED' }
      }
    );
  } catch (err) {
    logger.warn(`batchCompletePastBookings error: ${err.message}`);
  }
};

/**
 * Create a new charger reservation with distributed Redis locking and atomic MongoDB concurrency protection
 *
 * @param {object} params
 * @param {string} params.driverId - User ID of the driver
 * @param {string} params.chargerId - Target charger ID
 * @param {string} params.vehicleId - Selected driver vehicle ID
 * @param {string} params.date - 'YYYY-MM-DD'
 * @param {string} params.startTime - 'HH:mm'
 * @param {string} params.endTime - 'HH:mm'
 * @returns {Promise<object>} Created booking document
 */
export const createBooking = async ({
  driverId,
  chargerId,
  vehicleId,
  date,
  startTime,
  endTime,
  paymentMethod = 'PAY_ON_ARRIVAL'
}) => {
  // 1. Validate Driver Account
  const driver = await User.findById(driverId);
  if (!driver) {
    throw new NotFoundError('Driver account not found');
  }
  if (driver.role !== 'driver') {
    throw new ForbiddenError('Only drivers can create charging reservations');
  }
  if (driver.status !== 'active') {
    throw new ForbiddenError('Driver account is not active');
  }

  // 2. Validate Vehicle Ownership
  if (!vehicleId) {
    throw new BadRequestError('Please add a vehicle before making a booking.');
  }

  const driverVehiclesCount = await Vehicle.countDocuments({ user: driverId });
  if (driverVehiclesCount === 0) {
    throw new BadRequestError('Please add a vehicle before making a booking.');
  }

  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) {
    throw new NotFoundError('Selected vehicle not found');
  }
  if (vehicle.user.toString() !== driverId.toString()) {
    throw new ForbiddenError('You can only book charging slots using your own vehicles');
  }

  // 3. Validate Charger State
  const charger = await Charger.findById(chargerId);
  if (!charger) {
    throw new NotFoundError('Charger not found');
  }
  if (charger.status !== 'ACTIVE') {
    throw new BadRequestError('Charger is currently inactive');
  }
  if (charger.verificationStatus !== 'APPROVED') {
    throw new BadRequestError('Charger is not approved for public booking');
  }

  // 4. Validate Date and Time Format
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestError('Date must be formatted as YYYY-MM-DD');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    throw new BadRequestError('Start time must be formatted as HH:mm');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)) {
    throw new BadRequestError('End time must be formatted as HH:mm');
  }

  const startM = timeToMinutes(startTime);
  const endM = timeToMinutes(endTime);
  if (endM <= startM) {
    throw new BadRequestError('End time must be after start time');
  }

  const durationMinutes = endM - startM;
  if (durationMinutes <= 0 || durationMinutes > 1440) {
    throw new BadRequestError('Duration must be between 1 and 1440 minutes');
  }

  // 5. Charger Schedule & Timezone Validation
  const schedule = await ChargerSchedule.findOne({ charger: chargerId });
  const timezone = schedule?.timezone || 'Asia/Kolkata';

  // Check if requested time is in the past according to charger's local clock
  const localNow = getChargerLocalNow(timezone);
  if (date < localNow.dateStr || (date === localNow.dateStr && startM <= timeToMinutes(localNow.timeStr))) {
    throw new BadRequestError('Cannot book a charging slot in the past');
  }

  // Check Operational Windows (Exceptions take priority)
  const dayOfWeek = getDayOfWeekForDate(date);
  const exception = await AvailabilityException.findOne({ charger: chargerId, date });
  let operationalWindows = [];

  if (exception) {
    if (exception.type === 'CLOSED') {
      throw new BadRequestError('Charger is marked closed by host for this date');
    }
    operationalWindows = exception.windows || [];
  } else {
    const weeklySchedule = schedule?.weeklySchedule || {
      monday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
      tuesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
      wednesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
      thursday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
      friday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
      saturday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
      sunday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }
    };
    const dayConfig = weeklySchedule[dayOfWeek];
    if (!dayConfig || !dayConfig.enabled) {
      throw new BadRequestError(`Charger is closed on ${dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1)}s`);
    }
    operationalWindows = dayConfig.windows || [];
  }

  const slotWithinOperationalWindow = operationalWindows.some((w) => {
    const wStart = timeToMinutes(w.startTime);
    const wEnd = timeToMinutes(w.endTime);
    return startM >= wStart && endM <= wEnd;
  });

  if (!slotWithinOperationalWindow) {
    throw new BadRequestError('Requested charging slot falls outside the host operational availability windows');
  }

  // 6. Convert to Normalized UTC Timestamps
  const startAt = convertLocalToUTC(date, startTime, timezone);
  const endAt = convertLocalToUTC(date, endTime, timezone);

  // 7. Acquire Redis Distributed Lock for the Requested Slot
  const lockKey = buildBookingLockKey(chargerId, startAt, endAt);
  const lockToken = await acquireBookingLock(lockKey, 45);

  let session = null;
  let useTransaction = false;

  try {
    // Check if MongoDB deployment supports multi-document transactions (replica sets/sharded clusters)
    const topologyType = mongoose.connection.client?.topology?.description?.type;
    const canUseTransactions = topologyType === 'ReplicaSetWithPrimary' || topologyType === 'Sharded';

    if (canUseTransactions) {
      try {
        session = await mongoose.startSession();
        session.startTransaction();
        useTransaction = true;
      } catch (txErr) {
        if (session) {
          session.endSession();
          session = null;
        }
        useTransaction = false;
      }
    }

    // 8. Re-check Charger Status & Public Approval
    const freshCharger = await Charger.findById(chargerId, null, session ? { session } : {});
    if (!freshCharger || freshCharger.status !== 'ACTIVE' || freshCharger.verificationStatus !== 'APPROVED') {
      throw new BadRequestError('Charger is no longer active or approved');
    }

    // 9. Database Double-Booking Protection (Overlap Query)
    // Overlap condition: existing.startAt < requested.endAt AND existing.endAt > requested.startAt
    const overlappingBooking = await Booking.findOne(
      {
        charger: chargerId,
        status: { $in: ['PENDING', 'CONFIRMED'] },
        startAt: { $lt: endAt },
        endAt: { $gt: startAt }
      },
      null,
      session ? { session } : {}
    );

    if (overlappingBooking) {
      throw new ConflictError('This charging slot is no longer available.');
    }

    // 10. Calculate Pricing Snapshot
    const pricingSnapshot = calculateBookingPrice(freshCharger.pricing, durationMinutes, {
      powerOutput: freshCharger.powerOutput
    });

    // 11. Build Snapshots
    const chargerSnapshot = {
      title: freshCharger.title,
      address: freshCharger.address,
      city: freshCharger.city,
      connectorType: freshCharger.connectorType,
      chargerType: freshCharger.chargerType,
      powerOutput: freshCharger.powerOutput
    };

    const vehicleSnapshot = {
      make: vehicle.make,
      model: vehicle.model,
      registrationNumber: vehicle.registrationNumber,
      connectorType: vehicle.connectorType
    };

    // 12. Create Booking Document with Unique Booking Code
    let bookingCode = generateBookingCode();
    let codeExists = await Booking.findOne({ bookingCode }, null, session ? { session } : {});
    while (codeExists) {
      bookingCode = generateBookingCode();
      codeExists = await Booking.findOne({ bookingCode }, null, session ? { session } : {});
    }

    const paymentDueAt = (paymentMethod === 'PAY_ON_ARRIVAL')
      ? null
      : new Date(Date.now() + config.paymentTimeoutMinutes * 60 * 1000);

    const booking = new Booking({
      bookingCode,
      driver: driverId,
      host: freshCharger.host,
      charger: chargerId,
      vehicle: vehicleId,
      date,
      startTime,
      endTime,
      startAt,
      endAt,
      durationMinutes,
      status: 'CONFIRMED',
      pricingSnapshot,
      chargerSnapshot,
      vehicleSnapshot,
      paymentMethod: paymentMethod || 'PAY_ON_ARRIVAL',
      paymentStatus: 'UNPAID',
      paymentDueAt
    });

    await booking.save(session ? { session } : {});

    if (session && useTransaction) {
      await session.commitTransaction();
    }

    // 13. Invalidate Relevant Availability Cache
    await invalidateChargerAvailabilityCache(chargerId);

    // 14. Dispatch Notifications (safely without failing the booking)
    await dispatchNotificationSafe({
      recipientId: driverId,
      type: 'BOOKING_CONFIRMED',
      title: 'Booking Confirmed',
      message: `Your reservation at ${freshCharger.title} on ${date} (${startTime} - ${endTime}) is confirmed. Booking code: ${bookingCode}`,
      data: {
        bookingId: booking._id,
        chargerId,
        date,
        startTime,
        endTime,
        bookingCode
      },
      priority: 'HIGH',
      eventKey: `booking:${booking._id}:confirmed:driver`
    });

    await dispatchNotificationSafe({
      recipientId: freshCharger.host,
      type: 'BOOKING_CREATED',
      title: 'New Booking Received',
      message: `New reservation confirmed for ${freshCharger.title} on ${date} (${startTime} - ${endTime}).`,
      data: {
        bookingId: booking._id,
        chargerId,
        date,
        startTime,
        endTime,
        bookingCode
      },
      priority: 'HIGH',
      eventKey: `booking:${booking._id}:confirmed:host`
    });

    return booking;
  } catch (error) {
    if (session && useTransaction) {
      try {
        await session.abortTransaction();
      } catch (abortErr) {
        logger.error(`Error aborting transaction: ${abortErr.message}`);
      }
    }
    throw error;
  } finally {
    if (session) {
      session.endSession();
    }
    // Always release the Redis lock
    try {
      await releaseLock(lockKey, lockToken);
    } catch (releaseErr) {
      logger.warn(`Error releasing lock [${lockKey}]: ${releaseErr.message}`);
    }
  }
};

/**
 * Get all bookings of the authenticated driver with status/temporal filtering and pagination
 *
 * @param {string} driverId - Driver User ID
 * @param {object} query - Query parameters
 * @returns {Promise<object>} Paginated bookings list
 */
export const getDriverBookings = async (driverId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  // Batch-complete any confirmed bookings whose endAt has passed
  await batchCompletePastBookings({ driver: driverId });

  const filter = { driver: driverId };

  if (query.status) {
    filter.status = query.status.toUpperCase();
  } else if (query.upcoming === 'true' || query.upcoming === true) {
    filter.status = 'CONFIRMED';
    filter.endAt = { $gte: new Date() };
  } else if (query.past === 'true' || query.past === true) {
    filter.$or = [{ status: 'COMPLETED' }, { endAt: { $lt: new Date() } }];
  }

  const [total, bookings] = await Promise.all([
    Booking.countDocuments(filter),
    Booking.find(filter)
      .populate('charger', 'title address city connectorType powerOutput pricing')
      .populate('vehicle', 'make model registrationNumber connectorType')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    bookings,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

/**
 * Get booking details by ID with strict ownership/authorization checks
 *
 * @param {string} bookingId - Booking ID
 * @param {string} userId - Requesting user ID
 * @param {string} userRole - User role ('driver', 'host', 'admin')
 * @returns {Promise<object>} Booking document
 */
export const getBookingById = async (bookingId, userId, userRole) => {
  const booking = await Booking.findById(bookingId)
    .populate('charger', 'title address city state postalCode connectorType powerOutput chargingSpeed host')
    .populate('vehicle', 'make model registrationNumber connectorType batteryCapacity');

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  // Authorization Check
  if (userRole === 'driver') {
    if (booking.driver.toString() !== userId.toString()) {
      throw new NotFoundError('Booking not found'); // Do not leak existence
    }
  } else if (userRole === 'host') {
    if (booking.host.toString() !== userId.toString()) {
      throw new NotFoundError('Booking not found'); // Do not leak existence
    }
  } else if (userRole !== 'admin') {
    throw new ForbiddenError('Unauthorized access to booking');
  }

  await updateBookingStatusIfNeeded(booking);

  // If host requests, populate driver name safely without sensitive fields
  if (userRole === 'host') {
    const driver = await User.findById(booking.driver).select('name _id').lean();
    const bookingObj = booking.toObject ? booking.toObject() : booking;
    bookingObj.driver = driver;
    return bookingObj;
  }

  return booking;
};

/**
 * Get bookings for chargers owned by the authenticated host with filtering and pagination
 *
 * @param {string} hostId - Host User ID
 * @param {object} query - Query parameters
 * @returns {Promise<object>} Paginated host bookings
 */
export const getHostBookings = async (hostId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  // Batch-complete any past confirmed bookings
  await batchCompletePastBookings({ host: hostId });

  const filter = { host: hostId };

  if (query.charger) {
    filter.charger = query.charger;
  }
  if (query.date) {
    filter.date = query.date;
  }
  if (query.status) {
    filter.status = query.status.toUpperCase();
  } else if (query.upcoming === 'true' || query.upcoming === true) {
    filter.status = 'CONFIRMED';
    filter.endAt = { $gte: new Date() };
  } else if (query.past === 'true' || query.past === true) {
    filter.$or = [{ status: 'COMPLETED' }, { endAt: { $lt: new Date() } }];
  }

  const [total, bookings] = await Promise.all([
    Booking.countDocuments(filter),
    Booking.find(filter)
      .populate('charger', 'title address city connectorType powerOutput')
      .populate('vehicle', 'make model registrationNumber connectorType')
      .populate('driver', 'name _id') // Only safe driver identity
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    bookings,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

/**
 * Cancel an active booking and release charger availability
 *
 * @param {string} bookingId - Booking ID
 * @param {string} userId - Requesting user ID
 * @param {string} userRole - User role ('driver', 'host')
 * @param {string} [reason='Cancelled by user'] - Cancellation reason
 * @returns {Promise<object>} Updated booking
 */
export const cancelBooking = async (bookingId, userId, userRole, reason = 'Cancelled by driver') => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  // Authorization: Only the driver who owns the booking (or the host for their charger)
  if (userRole === 'driver') {
    if (booking.driver.toString() !== userId.toString()) {
      throw new ForbiddenError('You can only cancel your own bookings');
    }
  } else if (userRole === 'host') {
    if (booking.host.toString() !== userId.toString()) {
      throw new ForbiddenError("You cannot cancel another host's bookings");
    }
  } else if (userRole !== 'admin') {
    throw new ForbiddenError('Not authorized to cancel this booking');
  }

  // Status check: Only PENDING or CONFIRMED can be cancelled
  if (!['PENDING', 'CONFIRMED'].includes(booking.status)) {
    throw new BadRequestError(`Cannot cancel a booking with status ${booking.status}`);
  }

  // Cancellation Time Window Rule:
  // Driver can cancel until BOOKING_CANCELLATION_MINUTES before start time
  const cancellationWindowMinutes = config.bookingCancellationMinutes || 30;
  const cutoffTime = new Date(booking.startAt.getTime() - cancellationWindowMinutes * 60 * 1000);

  if (userRole !== 'admin' && new Date() > cutoffTime) {
    throw new BadRequestError('Cancellation is no longer available for this booking.');
  }

  booking.status = 'CANCELLED';
  booking.cancellation = {
    cancelledBy: userId,
    reason: reason || (userRole === 'admin' ? 'Cancelled by platform admin' : 'Cancelled by driver'),
    cancelledAt: new Date()
  };

  await booking.save();

  // Invalidate availability cache so slot immediately becomes bookable again
  await invalidateChargerAvailabilityCache(booking.charger);

  // Dispatch cancellation notification to affected party
  if (userRole === 'driver') {
    await dispatchNotificationSafe({
      recipientId: booking.host,
      type: 'BOOKING_CANCELLED',
      title: 'Booking Cancelled',
      message: `Reservation ${booking.bookingCode || ''} for ${booking.date} (${booking.startTime} - ${booking.endTime}) has been cancelled by the driver.`,
      data: {
        bookingId: booking._id,
        chargerId: booking.charger,
        bookingCode: booking.bookingCode
      },
      priority: 'MEDIUM',
      eventKey: `booking:${booking._id}:cancelled:host`
    });
  } else if (userRole === 'host') {
    await dispatchNotificationSafe({
      recipientId: booking.driver,
      type: 'BOOKING_CANCELLED',
      title: 'Booking Cancelled by Host',
      message: `Your reservation ${booking.bookingCode || ''} for ${booking.date} (${booking.startTime} - ${booking.endTime}) was cancelled by the host.`,
      data: {
        bookingId: booking._id,
        chargerId: booking.charger,
        bookingCode: booking.bookingCode
      },
      priority: 'HIGH',
      eventKey: `booking:${booking._id}:cancelled:driver`
    });
  } else if (userRole === 'admin') {
    // Notify both driver and host about admin cancellation
    await Promise.all([
      dispatchNotificationSafe({
        recipientId: booking.driver,
        type: 'BOOKING_CANCELLED',
        title: 'Booking Cancelled by Admin',
        message: `Your reservation ${booking.bookingCode || ''} for ${booking.date} was cancelled by platform admin: ${reason}`,
        data: { bookingId: booking._id, chargerId: booking.charger, bookingCode: booking.bookingCode },
        priority: 'HIGH',
        eventKey: `booking:${booking._id}:cancelled:admin:driver`
      }),
      dispatchNotificationSafe({
        recipientId: booking.host,
        type: 'BOOKING_CANCELLED',
        title: 'Booking Cancelled by Admin',
        message: `Reservation ${booking.bookingCode || ''} on your charger was cancelled by platform admin: ${reason}`,
        data: { bookingId: booking._id, chargerId: booking.charger, bookingCode: booking.bookingCode },
        priority: 'HIGH',
        eventKey: `booking:${booking._id}:cancelled:admin:host`
      })
    ]);
  }

  return booking;
};

export default {
  createBooking,
  getDriverBookings,
  getBookingById,
  getHostBookings,
  cancelBooking,
  updateBookingStatusIfNeeded
};
