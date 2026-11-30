import {
  createReview,
  updateReview,
  deleteReview,
  addHostReply,
  updateHostReply,
  getChargerReviews,
  getDriverReviews,
  getHostReviews,
  reportReview
} from '../services/review.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * POST /api/reviews
 * Driver submits a review for a completed charging booking
 */
export const createReviewHandler = async (req, res, next) => {
  try {
    const { bookingId, rating, title, comment } = req.body;
    const review = await createReview({
      bookingId,
      rating,
      title,
      comment,
      driverId: req.user._id
    });

    return sendSuccess(res, 201, 'Review submitted successfully', { review });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/reviews/:id
 * Driver updates their own review
 */
export const updateReviewHandler = async (req, res, next) => {
  try {
    const { rating, title, comment } = req.body;
    const review = await updateReview({
      reviewId: req.params.id,
      rating,
      title,
      comment,
      driverId: req.user._id
    });

    return sendSuccess(res, 200, 'Review updated successfully', { review });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/reviews/:id
 * Driver or Admin deletes a review
 */
export const deleteReviewHandler = async (req, res, next) => {
  try {
    const result = await deleteReview({
      reviewId: req.params.id,
      userId: req.user._id,
      userRole: req.user.role
    });

    return sendSuccess(res, 200, result.message);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/reviews/:id/reply
 * Host posts a reply to a review for their charger
 */
export const addHostReplyHandler = async (req, res, next) => {
  try {
    const { reply } = req.body;
    const review = await addHostReply({
      reviewId: req.params.id,
      reply,
      hostId: req.user._id
    });

    return sendSuccess(res, 200, 'Reply posted successfully', { review });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/reviews/:id/reply
 * Host edits their existing reply
 */
export const updateHostReplyHandler = async (req, res, next) => {
  try {
    const { reply } = req.body;
    const review = await updateHostReply({
      reviewId: req.params.id,
      reply,
      hostId: req.user._id
    });

    return sendSuccess(res, 200, 'Reply updated successfully', { review });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/chargers/:id/reviews
 * Public endpoint to fetch published reviews and rating summary for a charger
 */
export const getChargerReviewsHandler = async (req, res, next) => {
  try {
    const { page, limit, sort } = req.query;
    const result = await getChargerReviews({
      chargerId: req.params.id,
      page,
      limit,
      sort
    });

    return sendSuccess(res, 200, 'Charger reviews retrieved successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/reviews/my
 * Driver retrieves their own submitted reviews
 */
export const getMyReviewsHandler = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const result = await getDriverReviews({
      driverId: req.user._id,
      page,
      limit
    });

    return sendSuccess(res, 200, 'Driver reviews retrieved successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/host/reviews
 * Host retrieves reviews for their chargers
 */
export const getHostReviewsHandler = async (req, res, next) => {
  try {
    const { page, limit, chargerId } = req.query;
    const result = await getHostReviews({
      hostId: req.user._id,
      chargerId,
      page,
      limit
    });

    return sendSuccess(res, 200, 'Host reviews retrieved successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/reviews/:id/report
 * Authenticated user reports an inappropriate review
 */
export const reportReviewHandler = async (req, res, next) => {
  try {
    const { reason, description } = req.body;
    const result = await reportReview({
      reviewId: req.params.id,
      reason,
      description,
      reporterId: req.user._id
    });

    return sendSuccess(res, 201, result.message, { reportId: result.reportId });
  } catch (error) {
    next(error);
  }
};

export default {
  createReviewHandler,
  updateReviewHandler,
  deleteReviewHandler,
  addHostReplyHandler,
  updateHostReplyHandler,
  getChargerReviewsHandler,
  getMyReviewsHandler,
  getHostReviewsHandler,
  reportReviewHandler
};
