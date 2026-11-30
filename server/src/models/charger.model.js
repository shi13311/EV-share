import mongoose from 'mongoose';

export const CHARGER_TYPES = ['HOME_AC', 'WALLBOX', 'PORTABLE', 'DC_FAST', 'OTHER'];
export const CONNECTOR_TYPES = ['TYPE_2', 'CCS2', 'CHADEMO', 'GB_T', 'OTHER'];
export const CHARGING_SPEEDS = ['SLOW', 'NORMAL', 'FAST', 'RAPID'];
export const PRICING_TYPES = ['PER_KWH', 'PER_HOUR', 'FIXED', 'CUSTOM'];
export const LISTING_STATUSES = ['ACTIVE', 'INACTIVE', 'UNLISTED', 'DELETED'];
export const VERIFICATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];

export const DEFAULT_AMENITIES = [
  'Parking',
  'Covered Parking',
  'WiFi',
  'CCTV',
  'Restroom',
  'Waiting Area',
  'Food',
  'Security'
];

/**
 * GeoJSON Point Subschema
 */
const pointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
      required: true
    },
    // GeoJSON standard: [longitude, latitude]
    coordinates: {
      type: [Number],
      required: [true, 'Location coordinates [longitude, latitude] are required'],
      validate: {
        validator: function (coords) {
          if (!Array.isArray(coords) || coords.length !== 2) return false;
          const [lng, lat] = coords;
          return (
            typeof lng === 'number' &&
            typeof lat === 'number' &&
            !isNaN(lng) &&
            !isNaN(lat) &&
            lng >= -180 &&
            lng <= 180 &&
            lat >= -90 &&
            lat <= 90
          );
        },
        message: 'Coordinates must be valid numbers: [longitude (-180 to 180), latitude (-90 to 90)]'
      }
    }
  },
  { _id: false }
);

/**
 * Pricing Subschema
 */
const pricingSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: {
        values: PRICING_TYPES,
        message: '{VALUE} is not a valid pricing model. Allowed: ' + PRICING_TYPES.join(', ')
      },
      default: 'PER_KWH'
    },
    amount: {
      type: Number,
      required: [true, 'Pricing amount is required'],
      min: [0.01, 'Pricing amount must be greater than 0']
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
      uppercase: true
    }
  },
  { _id: false }
);

/**
 * Image Subschema
 */
const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true
    },
    caption: {
      type: String,
      trim: true,
      default: ''
    }
  },
  { _id: false }
);

/**
 * Charger Listing Schema
 */
const chargerSchema = new mongoose.Schema(
  {
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Charger host is required'],
      index: true
    },
    title: {
      type: String,
      required: [true, 'Charger title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
      default: ''
    },
    // Structured Address Fields
    address: {
      type: String,
      required: [true, 'Street address is required'],
      trim: true,
      minlength: [3, 'Address must be at least 3 characters'],
      maxlength: [250, 'Address cannot exceed 250 characters']
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      minlength: [2, 'City must be at least 2 characters'],
      maxlength: [100, 'City cannot exceed 100 characters'],
      index: true
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      minlength: [2, 'State must be at least 2 characters'],
      maxlength: [100, 'State cannot exceed 100 characters']
    },
    postalCode: {
      type: String,
      required: [true, 'Postal code is required'],
      trim: true,
      minlength: [3, 'Postal code must be at least 3 characters'],
      maxlength: [20, 'Postal code cannot exceed 20 characters']
    },
    country: {
      type: String,
      trim: true,
      default: 'India',
      maxlength: [100, 'Country cannot exceed 100 characters']
    },
    // GeoJSON Location for nearby geospatial search (Module 5 compatible)
    location: {
      type: pointSchema,
      required: [true, 'Geographical location is required']
    },
    // Technical Charger Specifications
    chargerType: {
      type: String,
      required: [true, 'Charger type is required'],
      enum: {
        values: CHARGER_TYPES,
        message: '{VALUE} is not a valid charger type. Allowed: ' + CHARGER_TYPES.join(', ')
      }
    },
    connectorType: {
      type: String,
      required: [true, 'Connector type is required'],
      enum: {
        values: CONNECTOR_TYPES,
        message: '{VALUE} is not a valid connector type. Allowed: ' + CONNECTOR_TYPES.join(', ')
      }
    },
    powerOutput: {
      type: Number,
      required: [true, 'Power output is required'],
      min: [0.1, 'Power output must be a positive number (> 0 kW)']
    },
    powerUnit: {
      type: String,
      default: 'kW',
      trim: true
    },
    chargingSpeed: {
      type: String,
      enum: {
        values: CHARGING_SPEEDS,
        message: '{VALUE} is not a valid charging speed. Allowed: ' + CHARGING_SPEEDS.join(', ')
      },
      default: 'NORMAL'
    },
    // Structured Pricing
    pricing: {
      type: pricingSchema,
      required: [true, 'Pricing details are required']
    },
    // Amenities List
    amenities: {
      type: [String],
      default: []
    },
    // Extensible Images List
    images: {
      type: [imageSchema],
      default: []
    },
    // Listing Lifecycle Status
    status: {
      type: String,
      enum: {
        values: LISTING_STATUSES,
        message: '{VALUE} is not a valid listing status. Allowed: ' + LISTING_STATUSES.join(', ')
      },
      default: 'INACTIVE',
      index: true
    },
    // Admin Verification Lifecycle Status
    verificationStatus: {
      type: String,
      enum: {
        values: VERIFICATION_STATUSES,
        message: '{VALUE} is not a valid verification status. Allowed: ' + VERIFICATION_STATUSES.join(', ')
      },
      default: 'PENDING',
      index: true
    },
    // Rating & Review Summary (Module 9)
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0
    },
    ratingDistribution: {
      1: { type: Number, default: 0 },
      2: { type: Number, default: 0 },
      3: { type: Number, default: 0 },
      4: { type: Number, default: 0 },
      5: { type: Number, default: 0 }
    }
  },
  {
    timestamps: true
  }
);

// 2dsphere geospatial index for future nearby search
chargerSchema.index({ location: '2dsphere' });

// Compound indexes for high-performance querying
chargerSchema.index({ host: 1, status: 1 });
chargerSchema.index({ status: 1, verificationStatus: 1 });
chargerSchema.index({ city: 1, status: 1, verificationStatus: 1 });
chargerSchema.index({ connectorType: 1, status: 1, verificationStatus: 1 });
chargerSchema.index({ 'pricing.amount': 1, status: 1, verificationStatus: 1 });
chargerSchema.index({ ratingAverage: -1, ratingCount: -1 });

export const Charger = mongoose.model('Charger', chargerSchema);
export default Charger;
