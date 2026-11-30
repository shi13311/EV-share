import React, { useState } from 'react';
import { AlertTriangle, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { reviewService } from '../../services';

const REPORT_REASONS = [
  { value: 'SPAM', label: 'Spam or advertising' },
  { value: 'ABUSE', label: 'Abuse or offensive language' },
  { value: 'HARASSMENT', label: 'Harassment or hate speech' },
  { value: 'FALSE_INFORMATION', label: 'False or misleading information' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate or explicit content' },
  { value: 'OTHER', label: 'Other violation' }
];

export const ReportModal = ({ reviewId, isOpen, onClose }) => {
  const [reason, setReason] = useState('INAPPROPRIATE_CONTENT');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    try {
      setSubmitting(true);
      await reviewService.reportReview(reviewId, {
        reason,
        description: description.trim()
      });
      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content max-w-md p-6 relative">
        <button
          type="button"
          className="absolute top-4 right-4 text-muted hover:text-foreground"
          onClick={onClose}
          disabled={submitting}
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-2 text-danger font-bold text-base mb-2">
          <AlertTriangle size={20} />
          <span>Report Inappropriate Review</span>
        </div>
        <p className="text-xs text-muted mb-4">
          Reports are evaluated privately by EV-Share platform moderators against community guidelines.
        </p>

        {success ? (
          <div className="alert-box alert-success text-xs py-4 flex items-center justify-center gap-2">
            <CheckCircle2 size={18} />
            <span>Report submitted successfully. Thank you.</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {error && (
              <div className="alert-box alert-error text-xs mb-4 flex items-center gap-2">
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-group mb-4">
              <label className="text-xs font-semibold block mb-1">Reason for Report *</label>
              <select
                className="form-select text-xs w-full"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={submitting}
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group mb-4">
              <label className="text-xs font-semibold block mb-1">
                Additional Details (Optional)
              </label>
              <textarea
                rows={3}
                className="form-input text-xs w-full"
                placeholder="Explain why this review violates community standards..."
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
              />
            </div>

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
                className="btn btn-danger btn-sm"
                disabled={submitting}
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ReportModal;
