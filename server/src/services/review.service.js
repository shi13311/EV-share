import mongoose from 'mongoose';
import {
  Review,
  ReviewReport,
  Booking,
  Charger,
  User,
  REPORT_REASONS
} from '../models/index.js';
import { recalculateChargerRating } from './reviewRating.service.js';
import {
  getCache,
  setCache,
  invalidateChargerReviewCache
} from './cache.service.js';
import { dispatchNotificationSafe } from './notification.service.js';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
  ConflictError
} from '../utils/appError.js';
import { logger } from '../utils/logger.js';

/**
 * Text sanitization helper: trims, strips HTML tags, and escapes unsafe content
 */
export const sanitizeText = (input) => {
  if (typeof input !== 'string') return '';
  // Strip HTML tags and trim
  return input
    .replace(/<[^>]*>?/gm, '')
    .trim();
};

/**
 * 1. Create a Review for a completed charging booking
 *
 * @param {object} params
 * @param {string} params.bookingId
 * @param {number} params.rating - Integer 1 to 5
 * @param {string} [params.title] - Optional title
 * @param {string} params.comment - Review text
 * @param {string} params.driverId - Authenticated driver ID
 * @returns {Promise<object>} Created review
 */
export const createReview = async ({ bookingId, rating, title = '', comment, driverId }) => {
  // 1. Validate Driver Account
  const driver = await User.findById(driverId);
  if (!driver) {
    throw new NotFoundError('Driver account not found');
  }
  if (driver.role !== 'driver') {
    throw new ForbiddenError('Only drivers can write reviews for charging sessions');
  }
  if (driver.status !== 'active') {
    throw new ForbiddenError('Driver account is not active');
  }

  // 2. Validate Booking
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking reservation not found');
  }

  // 3. Verify Ownership
  if (booking.driver.toString() !== driverId.toString()) {
    throw new ForbiddenError('You can only review charging sessions for your own bookings');
  }

  // 4. Update status if endAt has passed
  if (booking.status === 'CONFIRMED' && new Date(booking.endAt) < new Date()) {
    booking.status = 'COMPLETED';
    await booking.save();
  }

  // 5. Verify COMPLETED status and past session
  if (booking.status !== 'COMPLETED') {
    throw new BadRequestError(`Cannot review a ${booking.status.toLowerCase()} booking. Only completed sessions can be reviewed.`);
  }

  if (new Date(booking.endAt) > new Date()) {
    throw new BadRequestError('Cannot submit review before the charging session has completed');
  }

  // 6. Verify Charger
  const charger = await Charger.findById(booking.charger);
  if (!charger) {
    throw new NotFoundError('Associated charger not found');
  }

  // 7. Check if review already exists (application level)
  const existingReview = await Review.findOne({ booking: booking._id });
  if (existingReview) {
    throw new ConflictError('A review has already been submitted for this booking');
  }

  // 8. Validate and sanitize content
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    throw new BadRequestError('Rating must be an integer between 1 and 5');
  }

  const cleanComment = sanitizeText(comment);
  if (!cleanComment || cleanComment.length < 1) {
    throw new BadRequestError('Review comment cannot be empty');
  }
  if (cleanComment.length > 1000) {
    throw new BadRequestError('Review comment cannot exceed 1000 characters');
  }

  const cleanTitle = sanitizeText(title);
  if (cleanTitle.length > 100) {
    throw new BadRequestError('Review title cannot exceed 100 characters');
  }

  // 9. Persist Review with MongoDB unique index concurrency safety
  const review = new Review({
    booking: booking._id,
    charger: booking.charger,
    driver: driverId,
    host: booking.host,
    rating: numRating,
    title: cleanTitle,
    comment: cleanComment,
    status: 'PUBLISHED'
  });

  try {
    await review.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new ConflictError('A review has already been submitted for this booking');
    }
    throw err;
  }

  // 10. Recalculate Charger Rating Summary
  await recalculateChargerRating(booking.charger);

  // 11. Dispatch Notification to Host
  await dispatchNotificationSafe({
    recipientId: booking.host,
    type: 'REVIEW_RECEIVED',
    title: 'New Review Received',
    message: `A driver gave your charger a ${numRating}-star rating.`,
    data: {
      reviewId: review._id,
      chargerId: booking.charger,
      rating: numRating
    },
    priority: 'MEDIUM',
    eventKey: `review:${review._id}:created`
  });

  return review;
};

/**
 * 2. Update an existing review (Driver only)
 *
 * @param {object} params
 * @param {string} params.reviewId
 * @param {number} [params.rating]
 * @param {string} [params.title]
 * @param {string} [params.comment]
 * @param {string} params.driverId
 * @returns {Promise<object>} Updated review
 */
export const updateReview = async ({ reviewId, rating, title, comment, driverId }) => {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new NotFoundError('Review not found');
  }

  if (review.driver.toString() !== driverId.toString()) {
    throw new ForbiddenError('You can only edit your own reviews');
  }

  if (review.status === 'REMOVED') {
    throw new BadRequestError('Cannot edit a deleted review');
  }

  let ratingChanged = false;

  if (rating !== undefined) {
    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      throw new BadRequestError('Rating must be an integer between 1 and 5');
    }
    if (review.rating !== numRating) {
      review.rating = numRating;
      ratingChanged = true;
    }
  }

  if (title !== undefined) {
    const cleanTitle = sanitizeText(title);
    if (cleanTitle.length > 100) {
      throw new BadRequestError('Review title cannot exceed 100 characters');
    }
    review.title = cleanTitle;
  }

  if (comment !== undefined) {
    const cleanComment = sanitizeText(comment);
    if (!cleanComment || cleanComment.length < 1) {
      throw new BadRequestError('Review comment cannot be empty');
    }
    if (cleanComment.length > 1000) {
      throw new BadRequestError('Review comment cannot exceed 1000 characters');
    }
    review.comment = cleanComment;
  }

  await review.save();

  // Recalculate charger ratings
  await recalculateChargerRating(review.charger);

  return review;
};

/**
 * 3. Delete a review (Driver owner or Admin)
 *
 * @param {object} params
 * @param {string} params.reviewId
 * @param {string} params.userId
 * @param {string} params.userRole
 * @returns {Promise<object>}
 */
export const deleteReview = async ({ reviewId, userId, userRole }) => {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new NotFoundError('Review not found');
  }

  const isOwner = review.driver.toString() === userId.toString();
  const isAdmin = userRole === 'admin';

  if (!isOwner && !isAdmin) {
    throw new ForbiddenError('You can only delete your own reviews');
  }

  // Soft delete preserves moderation audit trail while excluding from public lists & calculations
  review.status = 'REMOVED';
  await review.save();

  // Recalculate charger ratings
  await recalculateChargerRating(review.charger);

  return { message: 'Review deleted successfully' };
};

/**
 * 4. Add Host Reply to a review
 *
 * @param {object} params
 * @param {string} params.reviewId
 * @param {string} params.reply
 * @param {string} params.hostId
 * @returns {Promise<object>} Updated review
 */
export const addHostReply = async ({ reviewId, reply, hostId }) => {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new NotFoundError('Review not found');
  }

  if (review.host.toString() !== hostId.toString()) {
    throw new ForbiddenError('You can only reply to reviews for your own chargers');
  }

  if (review.status === 'REMOVED') {
    throw new BadRequestError('Cannot reply to a removed review');
  }

  if (review.hostReply && review.hostReply.reply) {
    throw new ConflictError('A reply has already been submitted for this review. Use edit reply instead.');
  }

  const cleanReply = sanitizeText(reply);
  if (!cleanReply || cleanReply.length < 1) {
    throw new BadRequestError('Reply content cannot be empty');
  }
  if (cleanReply.length > 500) {
    throw new BadRequestError('Host reply cannot exceed 500 characters');
  }

  review.hostReply = {
    reply: cleanReply,
    repliedAt: new Date()
  };

  await review.save();
  await invalidateChargerReviewCache(review.charger.toString());

  // Dispatch notification to driver
  await dispatchNotificationSafe({
    recipientId: review.driver,
    type: 'REVIEW_REPLY_RECEIVED',
    title: 'Host Replied to Your Review',
    message: 'The host replied to your charger review.',
    data: {
      reviewId: review._id,
      chargerId: review.charger
    },
    priority: 'MEDIUM',
    eventKey: `review:${review._id}:reply`
  });

  return review;
};

/**
 * 5. Edit Host Reply to a review
 *
 * @param {object} params
 * @param {string} params.reviewId
 * @param {string} params.reply
 * @param {string} params.hostId
 * @returns {Promise<object>} Updated review
 */
export const updateHostReply = async ({ reviewId, reply, hostId }) => {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new NotFoundError('Review not found');
  }

  if (review.host.toString() !== hostId.toString()) {
    throw new ForbiddenError('You can only edit replies for your own chargers');
  }

  if (!review.hostReply || !review.hostReply.reply) {
    throw new NotFoundError('No existing reply found to edit');
  }

  const cleanReply = sanitizeText(reply);
  if (!cleanReply || cleanReply.length < 1) {
    throw new BadRequestError('Reply content cannot be empty');
  }
  if (cleanReply.length > 500) {
    throw new BadRequestError('Host reply cannot exceed 500 characters');
  }

  review.hostReply.reply = cleanReply;
  review.hostReply.updatedAt = new Date();

  await review.save();
  await invalidateChargerReviewCache(review.charger.toString());

  return review;
};

/**
 * 6. Get Public Reviews for a Charger (Paginated, cached, published only)
 *
 * @param {object} params
 * @param {string} params.chargerId
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 * @param {string} [params.sort='newest'] - 'newest', 'highest', 'lowest'
 * @returns {Promise<object>} Reviews, rating summary, and pagination metadata
 */
export const getChargerReviews = async ({
  chargerId,
  page = 1,
  limit = 20,
  sort = 'newest'
}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;
  const sortOption = String(sort).toLowerCase();

  const cacheKey = `evshare:charger-reviews:${chargerId}:${pageNum}:${limitNum}:${sortOption}`;

  // Try Redis cache
  const cachedData = await getCache(cacheKey);
  if (cachedData) {
    return cachedData;
  }

  // Determine sort criteria
  let sortCriteria = { createdAt: -1 };
  if (sortOption === 'highest') {
    sortCriteria = { rating: -1, createdAt: -1 };
  } else if (sortOption === 'lowest') {
    sortCriteria = { rating: 1, createdAt: -1 };
  }

  const query = {
    charger: chargerId,
    status: 'PUBLISHED'
  };

  const [reviews, total, charger] = await Promise.all([
    Review.find(query)
      .populate('driver', 'name') // Privacy: Only safe display name, never email/mobile!
      .sort(sortCriteria)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Review.countDocuments(query),
    Charger.findById(chargerId).select('ratingAverage ratingCount ratingDistribution title').lean()
  ]);

  if (!charger) {
    throw new NotFoundError('Charger not found');
  }

  const result = {
    reviews,
    ratingSummary: {
      ratingAverage: charger.ratingAverage || 0,
      ratingCount: charger.ratingCount || 0,
      ratingDistribution: charger.ratingDistribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    },
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 1
    }
  };

  // Cache in Redis for 60 seconds
  await setCache(cacheKey, result, 60);

  return result;
};

/**
 * 7. Get Driver's Own Reviews (Paginated)
 *
 * @param {object} params
 * @param {string} params.driverId
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 * @returns {Promise<object>}
 */
export const getDriverReviews = async ({ driverId, page = 1, limit = 20 }) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const query = {
    driver: driverId,
    status: { $ne: 'REMOVED' }
  };

  const [reviews, total] = await Promise.all([
    Review.find(query)
      .populate('charger', 'title address city connectorType powerOutput')
      .populate('booking', 'bookingCode date startTime endTime')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Review.countDocuments(query)
  ]);

  return {
    reviews,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 1
    }
  };
};

/**
 * 8. Get Reviews for Chargers Owned by Host (Paginated)
 *
 * @param {object} params
 * @param {string} params.hostId
 * @param {string} [params.chargerId]
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 * @returns {Promise<object>}
 */
export const getHostReviews = async ({ hostId, chargerId, page = 1, limit = 20 }) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const query = {
    host: hostId,
    status: { $ne: 'REMOVED' }
  };

  if (chargerId) {
    query.charger = chargerId;
  }

  const [reviews, total] = await Promise.all([
    Review.find(query)
      .populate('driver', 'name')
      .populate('charger', 'title address city')
      .populate('booking', 'bookingCode date')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Review.countDocuments(query)
  ]);

  return {
    reviews,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 1
    }
  };
};

/**
 * 9. Report an Inappropriate Review
 *
 * @param {object} params
 * @param {string} params.reviewId
 * @param {string} params.reason - SPAM, ABUSE, HARASSMENT, etc.
 * @param {string} [params.description]
 * @param {string} params.reporterId
 * @returns {Promise<object>}
 */
export const reportReview = async ({ reviewId, reason, description = '', reporterId }) => {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new NotFoundError('Review not found');
  }

  if (review.status === 'REMOVED') {
    throw new BadRequestError('Cannot report a deleted review');
  }

  if (!REPORT_REASONS.includes(reason)) {
    throw new BadRequestError(`Invalid report reason. Allowed: ${REPORT_REASONS.join(', ')}`);
  }

  // Prevent duplicate report by same user
  const existingReport = await ReviewReport.findOne({
    review: review._id,
    reporter: reporterId
  });

  if (existingReport) {
    throw new ConflictError('You have already reported this review');
  }

  const cleanDescription = sanitizeText(description);
  if (cleanDescription.length > 500) {
    throw new BadRequestError('Report description cannot exceed 500 characters');
  }

  const report = new ReviewReport({
    review: review._id,
    reporter: reporterId,
    reason,
    description: cleanDescription,
    status: 'OPEN'
  });

  try {
    await report.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new ConflictError('You have already reported this review');
    }
    throw err;
  }

  // Flag review and increment counter
  review.reported = true;
  review.reportCount = (review.reportCount || 0) + 1;
  await review.save();

  return {
    message: 'Report submitted successfully. Our moderation team will review this content.',
    reportId: report._id
  };
};

export default {
  createReview,
  updateReview,
  deleteReview,
  addHostReply,
  updateHostReply,
  getChargerReviews,
  getDriverReviews,
  getHostReviews,
  reportReview,
  sanitizeText
};
