import React, { useState } from 'react';
import { Star, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { reviewService } from '../../services';

export const ReviewModal = ({
  booking,
  existingReview = null,
  isOpen,
  onClose,
  onSuccess
}) => {
  const [rating, setRating] = useState(existingReview ? existingReview.rating : 5);
  const [hoverRating, setHoverRating] = useState(0);
  const [title, setTitle] = useState(existingReview ? existingReview.title || '' : '');
  const [comment, setComment] = useState(existingReview ? existingReview.comment || '' : '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!rating || rating < 1 || rating > 5) {
      setError('Please select a star rating between 1 and 5');
      return;
    }

    if (!comment.trim()) {
      setError('Review comment cannot be empty');
      return;
    }

    if (comment.trim().length > 1000) {
      setError('Review comment cannot exceed 1000 characters');
      return;
    }

    try {
      setSubmitting(true);
      if (existingReview) {
        await reviewService.updateReview(existingReview._id, {
          rating,
          title: title.trim(),
          comment: comment.trim()
        });
      } else {
        await reviewService.createReview({
          bookingId: booking._id,
          rating,
          title: title.trim(),
          comment: comment.trim()
        });
      }

      if (onSuccess) {
        onSuccess();
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-lg p-6 relative">
        <button
          type="button"
          className="absolute top-4 right-4 text-muted hover:text-foreground"
          onClick={onClose}
          disabled={submitting}
        >
          <X size={20} />
        </button>

        <h3 className="text-lg font-bold mb-1">
          {existingReview ? 'Edit Your Review' : 'Rate Your Charging Session'}
        </h3>
        <p className="text-xs text-muted mb-4">
          Station: <strong>{booking.chargerSnapshot?.title || booking.charger?.title || 'Charging Station'}</strong> ({booking.date})
        </p>

        {error && (
          <div className="alert-box alert-error text-xs mb-4 flex items-center gap-2">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Star Rating Selector */}
          <div className="form-group mb-4">
            <label className="text-xs font-semibold block mb-2">Overall Rating *</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  className="p-1 text-2xl transition-colors focus:outline-none"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  disabled={submitting}
                >
                  <Star
                    size={28}
                    className={`transition-colors ${
                      (hoverRating || rating) >= star
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-gray-300'
                    }`}
                  />
                </button>
              ))}
              <span className="text-sm font-bold ml-2 text-primary">
                {hoverRating || rating} / 5
              </span>
            </div>
          </div>

          {/* Title */}
          <div className="form-group mb-4">
            <label className="text-xs font-semibold block mb-1">Headline / Title (Optional)</label>
            <input
              type="text"
              className="form-input text-xs w-full"
              placeholder="e.g., Fast charger, easily accessible location"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
            />
          </div>

          {/* Comment */}
          <div className="form-group mb-4">
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold block">Your Experience Review *</label>
              <span className="text-3xs text-muted">
                {comment.length} / 1000 characters
              </span>
            </div>
            <textarea
              rows={4}
              className="form-input text-xs w-full"
              placeholder="Share details of your charging experience (charger speed, host helpfulness, parking space cleanliness)..."
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 mt-5">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={submitting}
            >
              {submitting
                ? 'Submitting...'
                : existingReview
                ? 'Update Review'
                : 'Submit Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReviewModal;
