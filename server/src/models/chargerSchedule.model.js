import mongoose from 'mongoose';

export const DAYS_OF_WEEK = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
];

export const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validate time window: HH:mm format and startTime < endTime (no cross-midnight)
 */
export const validateTimeWindow = (window) => {
  if (!window || typeof window !== 'object') return false;
  const { startTime, endTime } = window;
  if (!startTime || !endTime) return false;
  if (!TIME_REGEX.test(startTime) || !TIME_REGEX.test(endTime)) return false;
  return startTime < endTime;
};

/**
 * Validate that an array of windows does not contain overlaps
 */
export const validateNoOverlappingWindows = (windows = []) => {
  if (!Array.isArray(windows) || windows.length <= 1) return true;
  const sorted = [...windows].sort((a, b) => a.startTime.localeCompare(b.startTime));
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i].endTime > sorted[i + 1].startTime) {
      return false; // overlap found
    }
  }
  return true;
};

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

const dayScheduleSchema = new mongoose.Schema(
  {
    enabled: {
      type: Boolean,
      default: true
    },
    windows: {
      type: [windowSchema],
      default: () => [{ startTime: '09:00', endTime: '18:00' }],
      validate: [
        {
          validator: function (windows) {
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
    }
  },
  { _id: false }
);

const chargerScheduleSchema = new mongoose.Schema(
  {
    charger: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Charger',
      required: true,
      unique: true,
      index: true
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
      validate: {
        validator: function (tz) {
          try {
            Intl.DateTimeFormat(undefined, { timeZone: tz });
            return true;
          } catch {
            return false;
          }
        },
        message: 'Invalid IANA timezone'
      }
    },
    weeklySchedule: {
      monday: { type: dayScheduleSchema, default: () => ({ enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }) },
      tuesday: { type: dayScheduleSchema, default: () => ({ enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }) },
      wednesday: { type: dayScheduleSchema, default: () => ({ enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }) },
      thursday: { type: dayScheduleSchema, default: () => ({ enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }) },
      friday: { type: dayScheduleSchema, default: () => ({ enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }) },
      saturday: { type: dayScheduleSchema, default: () => ({ enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }) },
      sunday: { type: dayScheduleSchema, default: () => ({ enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }) }
    }
  },
  {
    timestamps: true
  }
);

const ChargerSchedule = mongoose.model('ChargerSchedule', chargerScheduleSchema);

export default ChargerSchedule;
