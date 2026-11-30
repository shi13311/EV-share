import { Router } from 'express';
import {
  createReviewHandler,
  updateReviewHandler,
  deleteReviewHandler,
  addHostReplyHandler,
  updateHostReplyHandler,
  getMyReviewsHandler,
  reportReviewHandler
} from '../controllers/review.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { reviewLimiter } from '../middleware/rateLimiter.middleware.js';
import {
  validateCreateReview,
  validateUpdateReview,
  validateHostReply,
  validateReportReview
} from '../validators/review.validator.js';

const router = Router();

// All review modification routes require authentication
router.use(requireAuth);

// POST /api/reviews - Driver creates a new review for a completed booking
router.post('/', requireRole('driver'), reviewLimiter, validateCreateReview, createReviewHandler);

// GET /api/reviews/my - Driver retrieves their own submitted reviews
router.get('/my', requireRole('driver'), getMyReviewsHandler);

// PATCH /api/reviews/:id - Driver updates their own review
router.patch('/:id', requireRole('driver'), validateUpdateReview, updateReviewHandler);

// DELETE /api/reviews/:id - Driver or Admin deletes a review
router.delete('/:id', deleteReviewHandler);

// POST /api/reviews/:id/reply - Host posts a reply to a review
router.post('/:id/reply', requireRole('host'), validateHostReply, addHostReplyHandler);

// PATCH /api/reviews/:id/reply - Host edits their existing reply
router.patch('/:id/reply', requireRole('host'), validateHostReply, updateHostReplyHandler);

// POST /api/reviews/:id/report - Authenticated user reports an inappropriate review
router.post('/:id/report', reviewLimiter, validateReportReview, reportReviewHandler);

export default router;
