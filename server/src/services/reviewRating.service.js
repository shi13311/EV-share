import mongoose from 'mongoose';
import { Review, Charger } from '../models/index.js';
import { invalidateChargerReviewCache } from './cache.service.js';
import { logger } from '../utils/logger.js';

/**
 * Review Rating Aggregation Service
 * Reusable, atomic calculation of charger ratings and distribution summary.
 */

/**
 * Recalculate and update rating summary for a charger from all PUBLISHED reviews.
 *
 * @param {string|mongoose.Types.ObjectId} chargerId
 * @returns {Promise<object>} Updated rating summary
 */
export const recalculateChargerRating = async (chargerId) => {
  if (!chargerId) {
    throw new Error('Charger ID is required to recalculate rating');
  }

  const objectId = new mongoose.Types.ObjectId(chargerId);

  // High-performance aggregation pipeline on PUBLISHED reviews only
  const stats = await Review.aggregate([
    {
      $match: {
        charger: objectId,
        status: 'PUBLISHED'
      }
    },
    {
      $group: {
        _id: null,
        totalRatings: { $sum: 1 },
        sumRating: { $sum: '$rating' },
        star1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
        star2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
        star3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
        star4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
        star5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } }
      }
    }
  ]);

  let ratingAverage = 0;
  let ratingCount = 0;
  let ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  if (stats.length > 0 && stats[0].totalRatings > 0) {
    ratingCount = stats[0].totalRatings;
    // Round to 1 decimal place (e.g. 4.6)
    ratingAverage = Math.round((stats[0].sumRating / ratingCount) * 10) / 10;
    ratingDistribution = {
      1: stats[0].star1,
      2: stats[0].star2,
      3: stats[0].star3,
      4: stats[0].star4,
      5: stats[0].star5
    };
  }

  // Update Charger document
  await Charger.findByIdAndUpdate(objectId, {
    ratingAverage,
    ratingCount,
    ratingDistribution
  });

  // Invalidate cache
  await invalidateChargerReviewCache(chargerId.toString());

  return {
    ratingAverage,
    ratingCount,
    ratingDistribution
  };
};

export default {
  recalculateChargerRating
};
