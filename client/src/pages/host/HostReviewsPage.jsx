import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Star,
  CornerDownRight,
  Send,
  AlertCircle,
  CheckCircle2,
  Edit2,
  Zap,
  Clock
} from 'lucide-react';
import { reviewService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const HostReviewsPage = () => {
  const [reviews, setReviews] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Replying state
  const [replyingReviewId, setReplyingReviewId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [replySuccess, setReplySuccess] = useState(null);
  const [replyError, setReplyError] = useState(null);

  const fetchReviews = async (page = 1) => {
    try {
      setLoading(true);
      setError(null);
      const res = await reviewService.getHostReviews({ page, limit: 10 });
      setReviews(res.data?.reviews || []);
      setPagination(res.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load host reviews');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews(1);
  }, []);

  const handleOpenReply = (rev) => {
    setReplyingReviewId(rev._id);
    setReplyText(rev.hostReply?.reply || '');
    setReplyError(null);
    setReplySuccess(null);
  };

  const handleCancelReply = () => {
    setReplyingReviewId(null);
    setReplyText('');
    setReplyError(null);
  };

  const handleSubmitReply = async (rev) => {
    if (!replyText.trim()) {
      setReplyError('Reply message cannot be empty');
      return;
    }

    try {
      setSubmittingReply(true);
      setReplyError(null);

      if (rev.hostReply?.reply) {
        await reviewService.updateHostReply(rev._id, { reply: replyText.trim() });
      } else {
        await reviewService.addHostReply(rev._id, { reply: replyText.trim() });
      }

      setReplySuccess('Reply posted successfully!');
      setReplyingReviewId(null);
      fetchReviews(pagination.page);
    } catch (err) {
      setReplyError(err.message || 'Failed to post reply');
    } finally {
      setSubmittingReply(false);
    }
  };

  return (
    <div className="discovery-page-container">
      {/* Header */}
      <div className="chargers-header-row mb-6">
        <div>
          <h1 className="page-title">Charger Reviews & Ratings</h1>
          <p className="text-muted text-sm">
            Review driver feedback across your listed charging stations and publish official responses.
          </p>
        </div>
      </div>

      {replySuccess && (
        <div className="alert-box alert-success text-xs mb-4 flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{replySuccess}</span>
        </div>
      )}

      {error && (
        <div className="alert-box alert-error text-xs mb-4 flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-12">
          <LoadingSpinner size="large" message="Loading charger reviews..." />
        </div>
      ) : reviews.length === 0 ? (
        <div className="empty-state-card text-center py-12">
          <MessageSquare size={40} className="mx-auto text-muted mb-3" />
          <h3 className="font-bold text-base">No Reviews Yet</h3>
          <p className="text-xs text-muted max-w-md mx-auto mt-1">
            When drivers complete charging sessions at your stations, their ratings and reviews will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div key={rev._id} className="detail-card p-5">
              <div className="flex justify-between items-start flex-wrap gap-3 mb-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-1">
                    <Zap size={14} />
                    <span>{rev.charger?.title || 'Charging Station'}</span>
                    <span className="text-muted font-normal">({rev.charger?.city})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-foreground">
                      {rev.driver?.name || 'Verified Driver'}
                    </span>
                    <span className="text-3xs text-muted">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {/* Rating Stars */}
                <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/30 px-2 py-1 rounded border border-amber-200 dark:border-amber-900">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                    {rev.rating} / 5
                  </span>
                </div>
              </div>

              {/* Title & Comment */}
              {rev.title && (
                <h4 className="font-bold text-xs text-foreground mb-1">{rev.title}</h4>
              )}
              <p className="text-xs text-foreground/80 whitespace-pre-wrap leading-relaxed mb-4">
                {rev.comment}
              </p>

              {/* Existing Host Reply */}
              {rev.hostReply?.reply && replyingReviewId !== rev._id && (
                <div className="bg-primary-soft/40 border-l-2 border-primary p-3 rounded-r mb-3 text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 font-bold text-primary text-2xs">
                      <CornerDownRight size={13} />
                      <span>Your Response</span>
                      {rev.hostReply.repliedAt && (
                        <span className="text-muted font-normal">
                          • {new Date(rev.hostReply.repliedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs text-primary flex items-center gap-1"
                      onClick={() => handleOpenReply(rev)}
                    >
                      <Edit2 size={12} />
                      <span>Edit Reply</span>
                    </button>
                  </div>
                  <p className="text-foreground/80 whitespace-pre-wrap leading-relaxed">
                    {rev.hostReply.reply}
                  </p>
                </div>
              )}

              {/* Reply Button if no reply yet */}
              {!rev.hostReply?.reply && replyingReviewId !== rev._id && (
                <div className="flex justify-end pt-2 border-t">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm flex items-center gap-1 text-xs"
                    onClick={() => handleOpenReply(rev)}
                  >
                    <CornerDownRight size={14} />
                    <span>Reply to Driver</span>
                  </button>
                </div>
              )}

              {/* Reply Form (Active) */}
              {replyingReviewId === rev._id && (
                <div className="bg-base-200/50 p-4 rounded-lg border mt-3">
                  <label className="text-xs font-semibold block mb-1">
                    {rev.hostReply?.reply ? 'Edit Your Response' : 'Write Response to Driver'}
                  </label>
                  {replyError && (
                    <div className="alert-box alert-error text-3xs mb-2 flex items-center gap-1">
                      <AlertCircle size={12} />
                      <span>{replyError}</span>
                    </div>
                  )}
                  <textarea
                    rows={3}
                    className="form-input text-xs w-full mb-3"
                    placeholder="Thank the driver or address their specific feedback (max 500 chars)..."
                    maxLength={500}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    disabled={submittingReply}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={handleCancelReply}
                      disabled={submittingReply}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs flex items-center gap-1"
                      onClick={() => handleSubmitReply(rev)}
                      disabled={submittingReply}
                    >
                      <Send size={12} />
                      <span>{submittingReply ? 'Posting...' : 'Post Reply'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex justify-between items-center pt-4 text-xs">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={pagination.page <= 1}
                onClick={() => fetchReviews(pagination.page - 1)}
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
                onClick={() => fetchReviews(pagination.page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default HostReviewsPage;
