import mongoose from 'mongoose';
import { TIME_REGEX, validateTimeWindow, validateNoOverlappingWindows } from './chargerSchedule.model.js';

export const EXCEPTION_TYPES = ['CLOSED', 'OPEN'];

const windowSchema = new mongoose.Schema(
  {
    startTime: {
      type: String,
      required: true,
      match: [TIME_REGEX, 'startTime must be in HH:mm 24-hour format']
    },
    endTime: {
      type: String,
      required: true,
      match: [TIME_REGEX, 'endTime must be in HH:mm 24-hour format']
    }
  },
  { _id: false }
);

const availabilityExceptionSchema = new mongoose.Schema(
  {
    charger: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Charger',
      required: true,
      index: true
    },
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format']
    },
    type: {
      type: String,
      enum: {
        values: EXCEPTION_TYPES,
        message: 'Exception type must be either CLOSED or OPEN'
      },
      default: 'CLOSED'
    },
    windows: {
      type: [windowSchema],
      default: [],
      validate: [
        {
          validator: function (windows) {
            if (this.type === 'CLOSED') return true; // CLOSED doesn't require windows
            return windows.every((w) => validateTimeWindow(w));
          },
          message: 'Each window must have startTime < endTime in HH:mm format without crossing midnight'
        },
        {
          validator: function (windows) {
            return validateNoOverlappingWindows(windows);
          },
          message: 'Windows on the same day must not overlap'
        }
      ]
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [200, 'Reason cannot exceed 200 characters'],
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index so a charger can have only one exception per date
availabilityExceptionSchema.index({ charger: 1, date: 1 }, { unique: true });

const AvailabilityException = mongoose.model('AvailabilityException', availabilityExceptionSchema);

export default AvailabilityException;
