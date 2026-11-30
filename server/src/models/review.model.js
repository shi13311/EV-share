import mongoose from 'mongoose';

export const REVIEW_STATUSES = ['PUBLISHED', 'HIDDEN', 'REMOVED'];

const hostReplySchema = new mongoose.Schema(
  {
    reply: {
      type: String,
      required: [true, 'Host reply content is required'],
      trim: true,
      maxlength: [500, 'Host reply cannot exceed 500 characters']
    },
    repliedAt: {
      type: Date,
      default: Date.now
    },
    updatedAt: {
      type: Date,
      default: null
    }
  },
  { _id: false }
);

const reviewSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: [true, 'Booking reference is required'],
      unique: true // Mandatory: exactly one review per booking
    },
    charger: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Charger',
      required: [true, 'Charger reference is required'],
      index: true
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Driver reference is required'],
      index: true
    },
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Host reference is required'],
      index: true
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Rating must be an integer between 1 and 5'
      }
    },
    title: {
      type: String,
      trim: true,
      maxlength: [100, 'Review title cannot exceed 100 characters'],
      default: ''
    },
    comment: {
      type: String,
      required: [true, 'Review comment is required'],
      trim: true,
      minlength: [1, 'Review comment cannot be empty'],
      maxlength: [1000, 'Review comment cannot exceed 1000 characters']
    },
    status: {
      type: String,
      enum: {
        values: REVIEW_STATUSES,
        message: '{VALUE} is not a valid review status'
      },
      default: 'PUBLISHED',
      index: true
    },
    hostReply: {
      type: hostReplySchema,
      default: null
    },
    reported: {
      type: Boolean,
      default: false,
      index: true
    },
    reportCount: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

// Indexes
reviewSchema.index({ charger: 1, status: 1, createdAt: -1 });
reviewSchema.index({ driver: 1, createdAt: -1 });
reviewSchema.index({ host: 1, createdAt: -1 });
reviewSchema.index({ rating: 1 });

const Review = mongoose.model('Review', reviewSchema);

export default Review;
