import mongoose from 'mongoose';
import {
  User,
  Charger,
  Booking,
  Payment,
  Review,
  ReviewReport,
  AdminLog,
  Vehicle
} from '../models/index.js';
import {
  invalidateChargerDiscoveryCache,
  invalidateChargerAvailabilityCache,
  invalidateChargerReviewCache
} from './cache.service.js';
import {
  notifyAccountSuspended,
  notifyAccountReactivated,
  notifyUsers,
  notifyRole,
  dispatchNotificationSafe
} from './notification.service.js';
import { notifyChargerApproved, notifyChargerRejected } from './charger.service.js';
import { cancelBooking as cancelBookingCore } from './booking.service.js';
import { processRefund as processRefundCore } from './payment.service.js';
import { recalculateChargerRating } from './reviewRating.service.js';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
  ConflictError
} from '../utils/appError.js';
import { logger } from '../utils/logger.js';

/**
 * Helper to record an immutable Admin Audit Log entry
 */
export const recordAdminLog = async ({
  adminId,
  action,
  entityType,
  entityId,
  targetUser = null,
  reason = '',
  metadata = {},
  req = null
}) => {
  try {
    const ipAddress = req?.ip || req?.headers?.['x-forwarded-for'] || null;
    const userAgent = req?.headers?.['user-agent'] || null;

    const log = new AdminLog({
      admin: adminId,
      action,
      entityType,
      entityId: entityId ? entityId.toString() : null,
      targetUser,
      reason,
      metadata,
      ipAddress,
      userAgent
    });

    await log.save();
    return log;
  } catch (err) {
    logger.error(`Failed to record admin log: ${err.message}`, { action, entityType, entityId });
    return null;
  }
};

/**
 * 1. PLATFORM DASHBOARD KPI METRICS
 */
export const getDashboardMetrics = async (query = {}) => {
  const { timeRange } = query;
  let dateFilter = {};

  if (timeRange === 'today') {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    dateFilter = { createdAt: { $gte: startOfToday } };
  } else if (timeRange === '7d') {
    const past7d = new Date();
    past7d.setDate(past7d.getDate() - 7);
    dateFilter = { createdAt: { $gte: past7d } };
  } else if (timeRange === '30d') {
    const past30d = new Date();
    past30d.setDate(past30d.getDate() - 30);
    dateFilter = { createdAt: { $gte: past30d } };
  }

  // Aggregated Counts & Stats concurrently
  const [
    userCounts,
    chargerCounts,
    bookingCounts,
    paymentStats,
    reviewCounts,
    reportCounts,
    recentBookings,
    recentChargers,
    recentReports
  ] = await Promise.all([
    // User aggregates
    User.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ['$status', 'suspended'] }, 1, 0] } },
          drivers: { $sum: { $cond: [{ $eq: ['$role', 'driver'] }, 1, 0] } },
          hosts: { $sum: { $cond: [{ $eq: ['$role', 'host'] }, 1, 0] } },
          admins: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } }
        }
      }
    ]),

    // Charger aggregates
    Charger.aggregate([
      { $match: { status: { $ne: 'DELETED' } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$status', 'ACTIVE'] }, 1, 0] } },
          unlisted: { $sum: { $cond: [{ $eq: ['$status', 'UNLISTED'] }, 1, 0] } },
          inactive: { $sum: { $cond: [{ $eq: ['$status', 'INACTIVE'] }, 1, 0] } },
          pendingVerification: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'PENDING'] }, 1, 0] } },
          approvedVerification: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'APPROVED'] }, 1, 0] } },
          rejectedVerification: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'REJECTED'] }, 1, 0] } }
        }
      }
    ]),

    // Booking aggregates
    Booking.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'PENDING'] }, 1, 0] } },
          confirmed: { $sum: { $cond: [{ $eq: ['$status', 'CONFIRMED'] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
          expired: { $sum: { $cond: [{ $eq: ['$status', 'EXPIRED'] }, 1, 0] } }
        }
      }
    ]),

    // Payment Financial Aggregates
    Payment.aggregate([
      {
        $group: {
          _id: null,
          totalTransactions: { $sum: 1 },
          paidTransactions: { $sum: { $cond: [{ $eq: ['$status', 'PAID'] }, 1, 0] } },
          refundedTransactions: { $sum: { $cond: [{ $eq: ['$status', 'REFUNDED'] }, 1, 0] } },
          partiallyRefundedTransactions: { $sum: { $cond: [{ $eq: ['$status', 'PARTIALLY_REFUNDED'] }, 1, 0] } },
          failedTransactions: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
          grossVolume: {
            $sum: {
              $cond: [{ $in: ['$status', ['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED']] }, '$amount', 0]
            }
          },
          netRevenue: {
            $sum: {
              $cond: [{ $eq: ['$status', 'PAID'] }, '$amount', 0]
            }
          }
        }
      }
    ]),

    // Reviews aggregates
    Review.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          published: { $sum: { $cond: [{ $eq: ['$status', 'PUBLISHED'] }, 1, 0] } },
          hidden: { $sum: { $cond: [{ $eq: ['$status', 'HIDDEN'] }, 1, 0] } },
          removed: { $sum: { $cond: [{ $eq: ['$status', 'REMOVED'] }, 1, 0] } },
          reported: { $sum: { $cond: ['$reported', 1, 0] } }
        }
      }
    ]),

    // Reports aggregates
    ReviewReport.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          open: { $sum: { $cond: [{ $eq: ['$status', 'OPEN'] }, 1, 0] } },
          reviewing: { $sum: { $cond: [{ $eq: ['$status', 'REVIEWING'] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'RESOLVED'] }, 1, 0] } },
          dismissed: { $sum: { $cond: [{ $eq: ['$status', 'DISMISSED'] }, 1, 0] } }
        }
      }
    ]),

    // Recent 5 Bookings
    Booking.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('driver', 'name email')
      .populate('charger', 'title city')
      .lean(),

    // Recent 5 Chargers awaiting verification
    Charger.find({ verificationStatus: 'PENDING', status: { $ne: 'DELETED' } })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('host', 'name email')
      .lean(),

    // Recent 5 Open Reports
    ReviewReport.find({ status: 'OPEN' })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('reporter', 'name email')
      .populate('review', 'rating comment status')
      .lean()
  ]);

  const defaultUserObj = { total: 0, active: 0, suspended: 0, drivers: 0, hosts: 0, admins: 0 };
  const defaultChargerObj = { total: 0, active: 0, unlisted: 0, inactive: 0, pendingVerification: 0, approvedVerification: 0, rejectedVerification: 0 };
  const defaultBookingObj = { total: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0, expired: 0 };
  const defaultPaymentObj = { totalTransactions: 0, paidTransactions: 0, refundedTransactions: 0, partiallyRefundedTransactions: 0, failedTransactions: 0, grossVolume: 0, netRevenue: 0 };
  const defaultReviewObj = { total: 0, published: 0, hidden: 0, removed: 0, reported: 0 };
  const defaultReportObj = { total: 0, open: 0, reviewing: 0, resolved: 0, dismissed: 0 };

  return {
    users: userCounts[0] || defaultUserObj,
    chargers: chargerCounts[0] || defaultChargerObj,
    bookings: bookingCounts[0] || defaultBookingObj,
    payments: paymentStats[0] || defaultPaymentObj,
    reviews: reviewCounts[0] || defaultReviewObj,
    reports: reportCounts[0] || defaultReportObj,
    recentBookings,
    recentChargers,
    recentReports
  };
};

/**
 * 2. USER MANAGEMENT
 */
export const getUsers = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};

  if (query.role) {
    filter.role = query.role.toLowerCase();
  }

  if (query.status) {
    filter.status = query.status.toLowerCase();
  }

  if (query.search) {
    const s = query.search.trim();
    filter.$or = [
      { name: { $regex: s, $options: 'i' } },
      { email: { $regex: s, $options: 'i' } },
      { phone: { $regex: s, $options: 'i' } }
    ];
  }

  const sortCriteria = { createdAt: -1 };
  if (query.sort === 'name_asc') sortCriteria.name = 1;
  else if (query.sort === 'name_desc') sortCriteria.name = -1;
  else if (query.sort === 'oldest') sortCriteria.createdAt = 1;

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .select('-password -__v')
      .sort(sortCriteria)
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    users,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

export const getUserDetails = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new BadRequestError('Invalid user ID format');
  }

  const user = await User.findById(userId).select('-password -__v').lean();
  if (!user) {
    throw new NotFoundError('User not found');
  }

  // Fetch associated vehicles, chargers, booking counts
  const [vehicles, chargers, totalBookingsAsDriver, totalBookingsAsHost, reviewsAuthored] = await Promise.all([
    Vehicle.find({ user: userId }).lean(),
    Charger.find({ host: userId, status: { $ne: 'DELETED' } }).lean(),
    Booking.countDocuments({ driver: userId }),
    Booking.countDocuments({ host: userId }),
    Review.countDocuments({ driver: userId })
  ]);

  return {
    user,
    vehicles,
    chargers,
    stats: {
      totalBookingsAsDriver,
      totalBookingsAsHost,
      reviewsAuthored
    }
  };
};

export const suspendUser = async ({ userId, adminId, reason = 'Administrative suspension', req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new BadRequestError('Invalid user ID format');
  }

  if (userId.toString() === adminId.toString()) {
    throw new BadRequestError('Cannot suspend your own admin account');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.role === 'admin') {
    throw new ForbiddenError('Cannot suspend another administrator');
  }

  user.status = 'suspended';
  await user.save();

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'USER_SUSPENDED',
    entityType: 'User',
    entityId: user._id,
    targetUser: user._id,
    reason,
    req
  });

  // Notify User
  await notifyAccountSuspended(user._id, reason);

  return { message: 'User suspended successfully', userId: user._id, status: user.status };
};

export const reactivateUser = async ({ userId, adminId, req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new BadRequestError('Invalid user ID format');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  user.status = 'active';
  await user.save();

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'USER_REACTIVATED',
    entityType: 'User',
    entityId: user._id,
    targetUser: user._id,
    reason: 'Administrative reactivation',
    req
  });

  // Notify User
  await notifyAccountReactivated(user._id);

  return { message: 'User reactivated successfully', userId: user._id, status: user.status };
};

/**
 * 3. CHARGER MANAGEMENT & MODERATION
 */
export const getChargers = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = { status: { $ne: 'DELETED' } };

  if (query.status) {
    filter.status = query.status.toUpperCase();
  }

  if (query.verificationStatus) {
    filter.verificationStatus = query.verificationStatus.toUpperCase();
  }

  if (query.chargerType) {
    filter.chargerType = query.chargerType.toUpperCase();
  }

  if (query.search) {
    const s = query.search.trim();
    filter.$or = [
      { title: { $regex: s, $options: 'i' } },
      { address: { $regex: s, $options: 'i' } },
      { city: { $regex: s, $options: 'i' } }
    ];
  }

  const [total, chargers] = await Promise.all([
    Charger.countDocuments(filter),
    Charger.find(filter)
      .populate('host', 'name email phone status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    chargers,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

export const getChargerDetails = async (chargerId) => {
  if (!mongoose.Types.ObjectId.isValid(chargerId)) {
    throw new BadRequestError('Invalid charger ID format');
  }

  const charger = await Charger.findById(chargerId)
    .populate('host', 'name email phone status')
    .lean();

  if (!charger || charger.status === 'DELETED') {
    throw new NotFoundError('Charger not found');
  }

  const [bookingCount, recentBookings] = await Promise.all([
    Booking.countDocuments({ charger: chargerId }),
    Booking.find({ charger: chargerId })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('driver', 'name email')
      .lean()
  ]);

  return {
    charger,
    stats: {
      totalBookings: bookingCount
    },
    recentBookings
  };
};

export const approveCharger = async ({ chargerId, adminId, req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(chargerId)) {
    throw new BadRequestError('Invalid charger ID format');
  }

  const charger = await Charger.findById(chargerId);
  if (!charger || charger.status === 'DELETED') {
    throw new NotFoundError('Charger not found');
  }

  charger.verificationStatus = 'APPROVED';
  charger.status = 'ACTIVE';
  await charger.save();

  // Cache invalidation
  await invalidateChargerDiscoveryCache();
  await invalidateChargerAvailabilityCache(charger._id.toString());

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'CHARGER_APPROVED',
    entityType: 'Charger',
    entityId: charger._id,
    targetUser: charger.host,
    reason: 'Listing verified and approved by admin',
    req
  });

  // Notify Host
  await notifyChargerApproved(charger._id);

  return {
    message: 'Charger approved and activated successfully',
    chargerId: charger._id,
    verificationStatus: charger.verificationStatus,
    status: charger.status
  };
};

export const rejectCharger = async ({ chargerId, adminId, reason = 'Listing criteria not met', req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(chargerId)) {
    throw new BadRequestError('Invalid charger ID format');
  }

  const charger = await Charger.findById(chargerId);
  if (!charger || charger.status === 'DELETED') {
    throw new NotFoundError('Charger not found');
  }

  charger.verificationStatus = 'REJECTED';
  charger.status = 'INACTIVE';
  await charger.save();

  // Cache invalidation
  await invalidateChargerDiscoveryCache();
  await invalidateChargerAvailabilityCache(charger._id.toString());

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'CHARGER_REJECTED',
    entityType: 'Charger',
    entityId: charger._id,
    targetUser: charger.host,
    reason,
    req
  });

  // Notify Host
  await notifyChargerRejected(charger._id, reason);

  return {
    message: 'Charger rejected',
    chargerId: charger._id,
    verificationStatus: charger.verificationStatus,
    status: charger.status
  };
};

export const unlistCharger = async ({ chargerId, adminId, reason = 'Unlisted by admin', req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(chargerId)) {
    throw new BadRequestError('Invalid charger ID format');
  }

  const charger = await Charger.findById(chargerId);
  if (!charger || charger.status === 'DELETED') {
    throw new NotFoundError('Charger not found');
  }

  charger.status = 'UNLISTED';
  await charger.save();

  // Cache invalidation
  await invalidateChargerDiscoveryCache();
  await invalidateChargerAvailabilityCache(charger._id.toString());

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'CHARGER_UNLISTED',
    entityType: 'Charger',
    entityId: charger._id,
    targetUser: charger.host,
    reason,
    req
  });

  // In-app Notification to host
  await dispatchNotificationSafe({
    recipientId: charger.host,
    type: 'CHARGER_UNLISTED',
    title: 'Charger Unlisted by Admin',
    message: `Your charger "${charger.title}" was unlisted by platform administration: ${reason}`,
    data: { chargerId: charger._id, reason },
    priority: 'HIGH',
    eventKey: `charger:${charger._id}:unlisted:${Date.now()}`
  });

  return {
    message: 'Charger unlisted successfully',
    chargerId: charger._id,
    status: charger.status
  };
};

export const listCharger = async ({ chargerId, adminId, req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(chargerId)) {
    throw new BadRequestError('Invalid charger ID format');
  }

  const charger = await Charger.findById(chargerId);
  if (!charger || charger.status === 'DELETED') {
    throw new NotFoundError('Charger not found');
  }

  if (charger.verificationStatus !== 'APPROVED') {
    throw new BadRequestError('Cannot activate an unverified or rejected charger. Approve it first.');
  }

  charger.status = 'ACTIVE';
  await charger.save();

  // Cache invalidation
  await invalidateChargerDiscoveryCache();
  await invalidateChargerAvailabilityCache(charger._id.toString());

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'CHARGER_LISTED',
    entityType: 'Charger',
    entityId: charger._id,
    targetUser: charger.host,
    reason: 'Charger relisted by admin',
    req
  });

  return {
    message: 'Charger activated successfully',
    chargerId: charger._id,
    status: charger.status
  };
};

/**
 * 4. BOOKINGS MANAGEMENT
 */
export const getBookings = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};

  if (query.status) {
    filter.status = query.status.toUpperCase();
  }

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus.toUpperCase();
  }

  if (query.chargerId && mongoose.Types.ObjectId.isValid(query.chargerId)) {
    filter.charger = query.chargerId;
  }

  if (query.driverId && mongoose.Types.ObjectId.isValid(query.driverId)) {
    filter.driver = query.driverId;
  }

  if (query.hostId && mongoose.Types.ObjectId.isValid(query.hostId)) {
    filter.host = query.hostId;
  }

  if (query.search) {
    const s = query.search.trim();
    filter.$or = [
      { bookingCode: { $regex: s, $options: 'i' } },
      { date: { $regex: s, $options: 'i' } }
    ];
  }

  const [total, bookings] = await Promise.all([
    Booking.countDocuments(filter),
    Booking.find(filter)
      .populate('driver', 'name email phone')
      .populate('host', 'name email phone')
      .populate('charger', 'title city connectorType')
      .populate('vehicle', 'make model registrationNumber')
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

export const getBookingDetails = async (bookingId) => {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    throw new BadRequestError('Invalid booking ID format');
  }

  const booking = await Booking.findById(bookingId)
    .populate('driver', 'name email phone')
    .populate('host', 'name email phone')
    .populate('charger', 'title address city state connectorType powerOutput pricing')
    .populate('vehicle', 'make model registrationNumber connectorType')
    .lean();

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  // Associated Payment if exists
  const payment = await Payment.findOne({ booking: bookingId }).lean();

  return {
    booking,
    payment
  };
};

export const cancelBookingByAdmin = async ({ bookingId, adminId, reason = 'Cancelled by platform admin', req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    throw new BadRequestError('Invalid booking ID format');
  }

  // Use core cancelBooking with 'admin' role
  const cancelledBooking = await cancelBookingCore(bookingId, adminId, 'admin', reason);

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'BOOKING_CANCELLED',
    entityType: 'Booking',
    entityId: cancelledBooking._id,
    targetUser: cancelledBooking.driver,
    reason,
    metadata: {
      chargerId: cancelledBooking.charger,
      hostId: cancelledBooking.host,
      bookingCode: cancelledBooking.bookingCode
    },
    req
  });

  return cancelledBooking;
};

/**
 * 5. PAYMENT & REFUND MANAGEMENT
 */
export const getPayments = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};

  if (query.status) {
    filter.status = query.status.toUpperCase();
  }

  if (query.provider) {
    filter.provider = query.provider.toLowerCase();
  }

  if (query.search) {
    const s = query.search.trim();
    filter.$or = [
      { providerOrderId: { $regex: s, $options: 'i' } },
      { providerPaymentId: { $regex: s, $options: 'i' } }
    ];
  }

  const [total, payments] = await Promise.all([
    Payment.countDocuments(filter),
    Payment.find(filter)
      .populate('driver', 'name email')
      .populate('host', 'name email')
      .populate('booking', 'bookingCode date startTime endTime')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    payments,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

export const getPaymentDetails = async (paymentId) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw new BadRequestError('Invalid payment ID format');
  }

  const payment = await Payment.findById(paymentId)
    .populate('driver', 'name email phone')
    .populate('host', 'name email phone')
    .populate('booking')
    .lean();

  if (!payment) {
    throw new NotFoundError('Payment transaction not found');
  }

  return payment;
};

export const refundPaymentByAdmin = async ({ paymentId, amount, reason = 'Admin initiated refund', adminId, req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw new BadRequestError('Invalid payment ID format');
  }

  // Use core processRefund with role 'admin'
  const refundResult = await processRefundCore({
    paymentId,
    amount,
    reason,
    userId: adminId,
    userRole: 'admin'
  });

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'PAYMENT_REFUNDED',
    entityType: 'Payment',
    entityId: paymentId,
    targetUser: refundResult.payment?.driver || null,
    reason,
    metadata: {
      amount,
      refundResult: refundResult.refund
    },
    req
  });

  return refundResult;
};

/**
 * 6. REVIEWS & REPORTS MODERATION
 */
export const getReviews = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};

  if (query.status) {
    filter.status = query.status.toUpperCase();
  }

  if (query.reported === 'true' || query.reported === true) {
    filter.reported = true;
  }

  if (query.chargerId && mongoose.Types.ObjectId.isValid(query.chargerId)) {
    filter.charger = query.chargerId;
  }

  if (query.search) {
    const s = query.search.trim();
    filter.$or = [
      { title: { $regex: s, $options: 'i' } },
      { comment: { $regex: s, $options: 'i' } }
    ];
  }

  const [total, reviews] = await Promise.all([
    Review.countDocuments(filter),
    Review.find(filter)
      .populate('driver', 'name email')
      .populate('charger', 'title city')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    reviews,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

export const moderateReview = async ({ reviewId, status, adminId, reason = 'Review moderation', req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw new BadRequestError('Invalid review ID format');
  }

  const allowedStatuses = ['PUBLISHED', 'HIDDEN', 'REMOVED'];
  if (!allowedStatuses.includes(status)) {
    throw new BadRequestError(`Invalid review status. Allowed: ${allowedStatuses.join(', ')}`);
  }

  const review = await Review.findById(reviewId);
  if (!review) {
    throw new NotFoundError('Review not found');
  }

  review.status = status;
  await review.save();

  // Recalculate charger rating average & distribution
  await recalculateChargerRating(review.charger);

  // Invalidate cache
  await invalidateChargerReviewCache(review.charger.toString());

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'REVIEW_MODERATED',
    entityType: 'Review',
    entityId: review._id,
    targetUser: review.driver,
    reason,
    metadata: { newStatus: status, chargerId: review.charger },
    req
  });

  return {
    message: `Review marked as ${status}`,
    reviewId: review._id,
    status: review.status
  };
};

export const getReports = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};

  if (query.status) {
    filter.status = query.status.toUpperCase();
  }

  if (query.reason) {
    filter.reason = query.reason.toUpperCase();
  }

  const [total, reports] = await Promise.all([
    ReviewReport.countDocuments(filter),
    ReviewReport.find(filter)
      .populate('reporter', 'name email')
      .populate({
        path: 'review',
        populate: [
          { path: 'driver', select: 'name email' },
          { path: 'charger', select: 'title' }
        ]
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    reports,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

export const resolveReport = async ({ reportId, actionTaken, adminId, note = '', req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(reportId)) {
    throw new BadRequestError('Invalid report ID format');
  }

  const report = await ReviewReport.findById(reportId);
  if (!report) {
    throw new NotFoundError('Review report not found');
  }

  report.status = 'RESOLVED';
  await report.save();

  // If moderation action requested on review
  if (actionTaken === 'HIDE_REVIEW' || actionTaken === 'REMOVE_REVIEW') {
    const statusMap = { HIDE_REVIEW: 'HIDDEN', REMOVE_REVIEW: 'REMOVED' };
    await moderateReview({
      reviewId: report.review,
      status: statusMap[actionTaken],
      adminId,
      reason: `Report resolved with action ${actionTaken}. Note: ${note}`,
      req
    });
  }

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'REPORT_RESOLVED',
    entityType: 'ReviewReport',
    entityId: report._id,
    targetUser: report.reporter,
    reason: note || 'Report resolved by admin',
    metadata: { actionTaken, reviewId: report.review },
    req
  });

  return {
    message: 'Report resolved successfully',
    reportId: report._id,
    status: report.status,
    actionTaken
  };
};

export const dismissReport = async ({ reportId, adminId, note = '', req = null }) => {
  if (!mongoose.Types.ObjectId.isValid(reportId)) {
    throw new BadRequestError('Invalid report ID format');
  }

  const report = await ReviewReport.findById(reportId);
  if (!report) {
    throw new NotFoundError('Review report not found');
  }

  report.status = 'DISMISSED';
  await report.save();

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'REPORT_DISMISSED',
    entityType: 'ReviewReport',
    entityId: report._id,
    targetUser: report.reporter,
    reason: note || 'Report dismissed by admin as non-violating',
    req
  });

  return {
    message: 'Report dismissed',
    reportId: report._id,
    status: report.status
  };
};

/**
 * 7. AUDIT LOGS
 */
export const getAuditLogs = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};

  if (query.action) {
    filter.action = query.action.toUpperCase();
  }

  if (query.entityType) {
    filter.entityType = query.entityType;
  }

  if (query.adminId && mongoose.Types.ObjectId.isValid(query.adminId)) {
    filter.admin = query.adminId;
  }

  const [total, logs] = await Promise.all([
    AdminLog.countDocuments(filter),
    AdminLog.find(filter)
      .populate('admin', 'name email')
      .populate('targetUser', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
  ]);

  return {
    logs,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};

/**
 * 8. BROADCAST NOTIFICATIONS
 */
export const broadcastNotification = async ({
  title,
  message,
  scope = 'all',
  targetRole = null,
  userIds = [],
  priority = 'MEDIUM',
  adminId,
  req = null
}) => {
  if (!title || !message) {
    throw new BadRequestError('Title and message are required for broadcast');
  }

  let recipientsCount = 0;

  if (scope === 'role' && targetRole) {
    const allowedRoles = ['driver', 'host'];
    if (!allowedRoles.includes(targetRole.toLowerCase())) {
      throw new BadRequestError(`Invalid target role. Allowed: ${allowedRoles.join(', ')}`);
    }
    const results = await notifyRole(targetRole.toLowerCase(), {
      type: 'SYSTEM',
      title,
      message,
      priority,
      eventKey: `broadcast:${Date.now()}:${Math.random().toString(36).substring(7)}`
    });
    recipientsCount = results.length;
  } else if (scope === 'users' && Array.isArray(userIds) && userIds.length > 0) {
    const results = await notifyUsers(userIds, {
      type: 'SYSTEM',
      title,
      message,
      priority,
      eventKey: `broadcast:${Date.now()}:${Math.random().toString(36).substring(7)}`
    });
    recipientsCount = results.length;
  } else {
    // All active users
    const allActive = await User.find({ status: 'active' }).select('_id').lean();
    const allIds = allActive.map((u) => u._id);
    const results = await notifyUsers(allIds, {
      type: 'SYSTEM',
      title,
      message,
      priority,
      eventKey: `broadcast:${Date.now()}:${Math.random().toString(36).substring(7)}`
    });
    recipientsCount = results.length;
  }

  // Audit Log
  await recordAdminLog({
    adminId,
    action: 'NOTIFICATION_BROADCAST',
    entityType: 'Notification',
    entityId: null,
    reason: `Broadcast sent to ${scope} (${recipientsCount} recipients)`,
    metadata: { title, message, scope, targetRole, recipientsCount },
    req
  });

  return {
    message: `Broadcast notification successfully dispatched to ${recipientsCount} recipients`,
    recipientsCount
  };
};

export default {
  recordAdminLog,
  getDashboardMetrics,
  getUsers,
  getUserDetails,
  suspendUser,
  reactivateUser,
  getChargers,
  getChargerDetails,
  approveCharger,
  rejectCharger,
  unlistCharger,
  listCharger,
  getBookings,
  getBookingDetails,
  cancelBookingByAdmin,
  getPayments,
  getPaymentDetails,
  refundPaymentByAdmin,
  getReviews,
  moderateReview,
  getReports,
  resolveReport,
  dismissReport,
  getAuditLogs,
  broadcastNotification
};
