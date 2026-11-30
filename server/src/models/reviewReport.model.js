import mongoose from 'mongoose';

export const REPORT_REASONS = [
  'SPAM',
  'ABUSE',
  'HARASSMENT',
  'FALSE_INFORMATION',
  'INAPPROPRIATE_CONTENT',
  'OTHER'
];

export const REPORT_STATUSES = ['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'];

const reviewReportSchema = new mongoose.Schema(
  {
    review: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Review',
      required: [true, 'Review reference is required'],
      index: true
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter reference is required'],
      index: true
    },
    reason: {
      type: String,
      required: [true, 'Report reason is required'],
      enum: {
        values: REPORT_REASONS,
        message: '{VALUE} is not a valid report reason'
      }
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Report description cannot exceed 500 characters'],
      default: ''
    },
    status: {
      type: String,
      enum: {
        values: REPORT_STATUSES,
        message: '{VALUE} is not a valid report status'
      },
      default: 'OPEN',
      index: true
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index prevents duplicate reports by same user on the same review
reviewReportSchema.index({ review: 1, reporter: 1 }, { unique: true });
reviewReportSchema.index({ status: 1, createdAt: -1 });

const ReviewReport = mongoose.model('ReviewReport', reviewReportSchema);

export default ReviewReport;
