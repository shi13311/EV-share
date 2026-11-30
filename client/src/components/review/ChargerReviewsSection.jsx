import React, { useState, useEffect } from 'react';
import {
  Star,
  MessageSquare,
  CornerDownRight,
  Flag,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { reviewService } from '../../services';
import LoadingSpinner from '../common/LoadingSpinner';
import ReportModal from './ReportModal';

export const ChargerReviewsSection = ({ chargerId }) => {
  const [reviews, setReviews] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({
    ratingAverage: 0,
    ratingCount: 0,
    ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Reporting modal state
  const [reportingReviewId, setReportingReviewId] = useState(null);

  const fetchReviews = async (page = 1, currentSort = sort) => {
    try {
      setLoading(true);
      setError(null);
      const res = await reviewService.getChargerReviews(chargerId, {
        page,
        limit: 10,
        sort: currentSort
      });
      setReviews(res.data?.reviews || []);
      setRatingSummary(
        res.data?.ratingSummary || {
          ratingAverage: 0,
          ratingCount: 0,
          ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
        }
      );
      setPagination(res.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load reviews');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (chargerId) {
      fetchReviews(1, sort);
    }
  }, [chargerId, sort]);

  const handleSortChange = (newSort) => {
    setSort(newSort);
    fetchReviews(1, newSort);
  };

  return (
    <div className="detail-card p-6 mt-6">
      <div className="flex justify-between items-center flex-wrap gap-4 mb-6">
        <div>
          <h3 className="detail-card-title text-base font-bold flex items-center gap-2">
            <MessageSquare size={18} className="text-primary" /> Driver Ratings & Reviews
          </h3>
          <p className="text-xs text-muted">
            Verified ratings submitted by EV drivers following completed charging sessions.
          </p>
        </div>

        {/* Sort Dropdown */}
        <div className="flex items-center gap-2 text-xs">
          <ArrowUpDown size={14} className="text-muted" />
          <span className="text-muted">Sort by:</span>
          <select
            className="form-select text-xs py-1 px-2 border rounded"
            value={sort}
            onChange={(e) => handleSortChange(e.target.value)}
          >
            <option value="newest">Newest First</option>
            <option value="highest">Highest Rating</option>
            <option value="lowest">Lowest Rating</option>
          </select>
        </div>
      </div>

      {/* Rating Summary Breakdown Box */}
      <div className="grid sm:grid-cols-3 gap-6 bg-base-200/40 p-5 rounded-lg border mb-6">
        {/* Big Rating Average */}
        <div className="flex flex-col items-center justify-center text-center sm:border-r border-base-300 pr-4">
          <div className="text-4xl font-extrabold text-foreground flex items-center gap-1">
            {ratingSummary.ratingAverage > 0 ? ratingSummary.ratingAverage.toFixed(1) : '0.0'}
            <Star size={28} className="fill-amber-400 text-amber-400" />
          </div>
          <div className="text-xs text-muted mt-1">
            Based on {ratingSummary.ratingCount} {ratingSummary.ratingCount === 1 ? 'review' : 'reviews'}
          </div>
        </div>

        {/* Distribution Bars */}
        <div className="sm:col-span-2 flex flex-col justify-center gap-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = ratingSummary.ratingDistribution?.[star] || 0;
            const percent =
              ratingSummary.ratingCount > 0
                ? Math.round((count / ratingSummary.ratingCount) * 100)
                : 0;

            return (
              <div key={star} className="flex items-center gap-2 text-xs">
                <span className="w-8 font-semibold flex items-center justify-end gap-0.5 text-muted">
                  {star} <Star size={11} className="fill-amber-400 text-amber-400" />
                </span>
                <div className="flex-1 bg-gray-200 dark:bg-gray-700 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-400 h-full rounded-full transition-all duration-300"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <span className="w-8 text-right text-muted text-3xs">{count}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Review List */}
      {loading ? (
        <div className="py-8">
          <LoadingSpinner size="medium" message="Loading reviews..." />
        </div>
      ) : error ? (
        <div className="alert-box alert-error text-xs mb-4">
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-8 text-muted text-xs">
          No published reviews yet. Be the first driver to book and rate this station!
        </div>
      ) : (
        <div className="divide-y divide-base-300">
          {reviews.map((rev) => (
            <div key={rev._id} className="py-4">
              <div className="flex justify-between items-start mb-1">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-foreground">
                      {rev.driver?.name || 'Verified Driver'}
                    </span>
                    <span className="text-3xs text-muted">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 mt-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        size={13}
                        className={
                          s <= rev.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-gray-300 dark:text-gray-600'
                        }
                      />
                    ))}
                    {rev.title && (
                      <span className="font-bold text-xs ml-2 text-foreground">
                        {rev.title}
                      </span>
                    )}
                  </div>
                </div>

                {/* Report Action */}
                <button
                  type="button"
                  className="text-muted hover:text-danger text-3xs flex items-center gap-1 transition-colors"
                  title="Report inappropriate review"
                  onClick={() => setReportingReviewId(rev._id)}
                >
                  <Flag size={12} />
                  <span>Report</span>
                </button>
              </div>

              {/* Review Comment Body (Safe plain text rendering) */}
              <p className="text-xs text-foreground/80 mt-2 whitespace-pre-wrap leading-relaxed">
                {rev.comment}
              </p>

              {/* Host Reply if present */}
              {rev.hostReply?.reply && (
                <div className="bg-primary-soft/40 border-l-2 border-primary p-3 rounded-r mt-3 text-xs ml-3">
                  <div className="flex items-center gap-1.5 font-bold text-primary mb-1 text-2xs">
                    <CornerDownRight size={13} />
                    <span>Response from Host</span>
                    {rev.hostReply.repliedAt && (
                      <span className="text-muted font-normal">
                        • {new Date(rev.hostReply.repliedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className="text-foreground/80 whitespace-pre-wrap leading-relaxed">
                    {rev.hostReply.reply}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex justify-between items-center mt-6 pt-4 border-t text-xs">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={pagination.page <= 1}
            onClick={() => fetchReviews(pagination.page - 1, sort)}
          >
            Previous
          </button>
          <span className="text-muted">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => fetchReviews(pagination.page + 1, sort)}
          >
            Next
          </button>
        </div>
      )}

      {/* Report Modal */}
      {reportingReviewId && (
        <ReportModal
          reviewId={reportingReviewId}
          isOpen={Boolean(reportingReviewId)}
          onClose={() => setReportingReviewId(null)}
        />
      )}
    </div>
  );
};

export default ChargerReviewsSection;
