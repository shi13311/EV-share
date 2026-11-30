import mongoose from 'mongoose';

export const CONNECTOR_TYPES = ['TYPE_2', 'CCS2', 'CHAdeMO', 'GB_T', 'OTHER'];
export const CHARGING_TYPES = ['AC', 'DC', 'BOTH', 'UNKNOWN'];

const vehicleSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Vehicle owner is required'],
      index: true
    },
    make: {
      type: String,
      required: [true, 'Vehicle make is required'],
      trim: true,
      minlength: [1, 'Make must be at least 1 character'],
      maxlength: [50, 'Make cannot exceed 50 characters']
    },
    model: {
      type: String,
      required: [true, 'Vehicle model is required'],
      trim: true,
      minlength: [1, 'Model must be at least 1 character'],
      maxlength: [50, 'Model cannot exceed 50 characters']
    },
    variant: {
      type: String,
      trim: true,
      maxlength: [50, 'Variant cannot exceed 50 characters'],
      default: ''
    },
    registrationNumber: {
      type: String,
      required: [true, 'Registration number is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Registration number must be at least 2 characters'],
      maxlength: [20, 'Registration number cannot exceed 20 characters']
    },
    batteryCapacity: {
      type: Number,
      required: [true, 'Battery capacity is required'],
      min: [0.1, 'Battery capacity must be a positive number (> 0 kWh)']
    },
    connectorType: {
      type: String,
      required: [true, 'Connector type is required'],
      enum: {
        values: CONNECTOR_TYPES,
        message: '{VALUE} is not a valid connector type. Allowed: ' + CONNECTOR_TYPES.join(', ')
      }
    },
    chargingType: {
      type: String,
      enum: {
        values: CHARGING_TYPES,
        message: '{VALUE} is not a valid charging type. Allowed: ' + CHARGING_TYPES.join(', ')
      },
      default: 'AC'
    },
    year: {
      type: Number,
      min: [1990, 'Vehicle year must be 1990 or later'],
      max: [new Date().getFullYear() + 2, 'Vehicle year cannot be in the distant future'],
      default: null
    },
    image: {
      type: String,
      default: null
    },
    isPrimary: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

// Compound index to ensure registration number uniqueness per driver/user
vehicleSchema.index({ user: 1, registrationNumber: 1 }, { unique: true });
// Index for fast querying of user's vehicles and primary vehicle
vehicleSchema.index({ user: 1, isPrimary: 1 });

export const Vehicle = mongoose.model('Vehicle', vehicleSchema);
export default Vehicle;
