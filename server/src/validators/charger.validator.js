import { AppError } from '../utils/appError.js';
import {
  CHARGER_TYPES,
  CONNECTOR_TYPES,
  CHARGING_SPEEDS,
  PRICING_TYPES,
  LISTING_STATUSES
} from '../models/charger.model.js';

/**
 * Validation middleware for creating a charger listing
 */
export const validateCreateCharger = (req, res, next) => {
  const {
    title,
    description,
    address,
    city,
    state,
    postalCode,
    country,
    latitude,
    longitude,
    chargerType,
    connectorType,
    powerOutput,
    chargingSpeed,
    pricing,
    amenities,
    images
  } = req.body;

  // 1. Title Validation
  if (!title || typeof title !== 'string' || !title.trim()) {
    return next(new AppError('Charger title is required', 400));
  }
  if (title.trim().length < 3 || title.trim().length > 120) {
    return next(new AppError('Charger title must be between 3 and 120 characters', 400));
  }

  // 2. Description (Optional)
  if (description !== undefined && description !== null) {
    if (typeof description !== 'string') {
      return next(new AppError('Description must be a text string', 400));
    }
    if (description.trim().length > 1500) {
      return next(new AppError('Description cannot exceed 1500 characters', 400));
    }
  }

  // 3. Address Validation
  if (!address || typeof address !== 'string' || !address.trim() || address.trim().length < 3) {
    return next(new AppError('Street address is required (at least 3 characters)', 400));
  }

  // 4. City Validation
  if (!city || typeof city !== 'string' || !city.trim() || city.trim().length < 2) {
    return next(new AppError('City is required (at least 2 characters)', 400));
  }

  // 5. State Validation
  if (!state || typeof state !== 'string' || !state.trim() || state.trim().length < 2) {
    return next(new AppError('State is required (at least 2 characters)', 400));
  }

  // 6. Postal Code Validation
  if (!postalCode || typeof postalCode !== 'string' || !postalCode.trim() || postalCode.trim().length < 3) {
    return next(new AppError('Postal code is required (at least 3 characters)', 400));
  }

  // 7. Geolocation (Latitude & Longitude) Validation
  const parsedLat = Number(latitude);
  const parsedLng = Number(longitude);

  if (latitude === undefined || latitude === null || isNaN(parsedLat)) {
    return next(new AppError('Latitude is required and must be a valid number', 400));
  }
  if (parsedLat < -90 || parsedLat > 90) {
    return next(new AppError('Latitude must be between -90 and +90 degrees', 400));
  }

  if (longitude === undefined || longitude === null || isNaN(parsedLng)) {
    return next(new AppError('Longitude is required and must be a valid number', 400));
  }
  if (parsedLng < -180 || parsedLng > 180) {
    return next(new AppError('Longitude must be between -180 and +180 degrees', 400));
  }

  // 8. Charger Type Validation
  if (!chargerType || typeof chargerType !== 'string') {
    return next(new AppError(`Charger type is required. Allowed: ${CHARGER_TYPES.join(', ')}`, 400));
  }
  const normalizedChargerType = chargerType.toUpperCase().trim();
  if (!CHARGER_TYPES.includes(normalizedChargerType)) {
    return next(new AppError(`Invalid charger type '${chargerType}'. Allowed: ${CHARGER_TYPES.join(', ')}`, 400));
  }

  // 9. Connector Type Validation
  if (!connectorType || typeof connectorType !== 'string') {
    return next(new AppError(`Connector type is required. Allowed: ${CONNECTOR_TYPES.join(', ')}`, 400));
  }
  const normalizedConnectorType = connectorType.toUpperCase().trim();
  if (!CONNECTOR_TYPES.includes(normalizedConnectorType)) {
    return next(new AppError(`Invalid connector type '${connectorType}'. Allowed: ${CONNECTOR_TYPES.join(', ')}`, 400));
  }

  // 10. Power Output Validation
  const parsedPower = Number(powerOutput);
  if (powerOutput === undefined || powerOutput === null || isNaN(parsedPower) || parsedPower <= 0) {
    return next(new AppError('Power output must be a positive number (> 0 kW)', 400));
  }

  // 11. Charging Speed (Optional)
  let normalizedSpeed = 'NORMAL';
  if (chargingSpeed) {
    normalizedSpeed = chargingSpeed.toUpperCase().trim();
    if (!CHARGING_SPEEDS.includes(normalizedSpeed)) {
      return next(new AppError(`Invalid charging speed '${chargingSpeed}'. Allowed: ${CHARGING_SPEEDS.join(', ')}`, 400));
    }
  }

  // 12. Pricing Validation
  if (!pricing || typeof pricing !== 'object') {
    return next(new AppError('Pricing details are required', 400));
  }

  const parsedAmount = Number(pricing.amount);
  if (pricing.amount === undefined || pricing.amount === null || isNaN(parsedAmount) || parsedAmount <= 0) {
    return next(new AppError('Pricing amount must be a positive number (> 0)', 400));
  }

  let pricingType = 'PER_KWH';
  if (pricing.type) {
    pricingType = pricing.type.toUpperCase().trim();
    if (!PRICING_TYPES.includes(pricingType)) {
      return next(new AppError(`Invalid pricing type '${pricing.type}'. Allowed: ${PRICING_TYPES.join(', ')}`, 400));
    }
  }

  const pricingCurrency = (pricing.currency && typeof pricing.currency === 'string')
    ? pricing.currency.trim().toUpperCase()
    : 'INR';

  // 13. Amenities (Optional array)
  let sanitizedAmenities = [];
  if (amenities !== undefined && amenities !== null) {
    if (!Array.isArray(amenities)) {
      return next(new AppError('Amenities must be an array of strings', 400));
    }
    sanitizedAmenities = amenities
      .filter((item) => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }

  // 14. Images (Optional array)
  let sanitizedImages = [];
  if (images !== undefined && images !== null) {
    if (!Array.isArray(images)) {
      return next(new AppError('Images must be an array of image items', 400));
    }
    sanitizedImages = images
      .map((img) => {
        if (typeof img === 'string') {
          return { url: img.trim(), caption: '' };
        }
        if (typeof img === 'object' && img?.url) {
          return { url: String(img.url).trim(), caption: img.caption ? String(img.caption).trim() : '' };
        }
        return null;
      })
      .filter(Boolean);
  }

  // Formulate cleaned body
  req.body = {
    title: title.trim(),
    description: description ? description.trim() : '',
    address: address.trim(),
    city: city.trim(),
    state: state.trim(),
    postalCode: postalCode.trim(),
    country: (country && typeof country === 'string') ? country.trim() : 'India',
    // Strictly formatted GeoJSON: [longitude, latitude]
    location: {
      type: 'Point',
      coordinates: [parsedLng, parsedLat]
    },
    chargerType: normalizedChargerType,
    connectorType: normalizedConnectorType,
    powerOutput: parsedPower,
    powerUnit: 'kW',
    chargingSpeed: normalizedSpeed,
    pricing: {
      type: pricingType,
      amount: parsedAmount,
      currency: pricingCurrency
    },
    amenities: sanitizedAmenities,
    images: sanitizedImages
  };

  // Strip protected / privileged fields strictly
  delete req.body.host;
  delete req.body._id;
  delete req.body.verificationStatus;
  delete req.body.adminApproval;
  delete req.body.status;
  delete req.body.createdAt;
  delete req.body.updatedAt;

  next();
};

/**
 * Validation middleware for updating a charger listing
 */
export const validateUpdateCharger = (req, res, next) => {
  const {
    title,
    description,
    address,
    city,
    state,
    postalCode,
    country,
    latitude,
    longitude,
    chargerType,
    connectorType,
    powerOutput,
    chargingSpeed,
    pricing,
    amenities,
    images
  } = req.body;

  // Title
  if (title !== undefined) {
    if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) {
      return next(new AppError('Charger title must be between 3 and 120 characters', 400));
    }
    req.body.title = title.trim();
  }

  // Description
  if (description !== undefined && description !== null) {
    if (typeof description !== 'string') {
      return next(new AppError('Description must be a text string', 400));
    }
    if (description.trim().length > 1500) {
      return next(new AppError('Description cannot exceed 1500 characters', 400));
    }
    req.body.description = description.trim();
  }

  // Address
  if (address !== undefined) {
    if (typeof address !== 'string' || address.trim().length < 3) {
      return next(new AppError('Street address must be at least 3 characters', 400));
    }
    req.body.address = address.trim();
  }

  // City
  if (city !== undefined) {
    if (typeof city !== 'string' || city.trim().length < 2) {
      return next(new AppError('City must be at least 2 characters', 400));
    }
    req.body.city = city.trim();
  }

  // State
  if (state !== undefined) {
    if (typeof state !== 'string' || state.trim().length < 2) {
      return next(new AppError('State must be at least 2 characters', 400));
    }
    req.body.state = state.trim();
  }

  // Postal Code
  if (postalCode !== undefined) {
    if (typeof postalCode !== 'string' || postalCode.trim().length < 3) {
      return next(new AppError('Postal code must be at least 3 characters', 400));
    }
    req.body.postalCode = postalCode.trim();
  }

  // Country
  if (country !== undefined) {
    if (typeof country !== 'string' || !country.trim()) {
      return next(new AppError('Country cannot be empty', 400));
    }
    req.body.country = country.trim();
  }

  // Coordinates: latitude and/or longitude
  if (latitude !== undefined || longitude !== undefined) {
    if (latitude === undefined || longitude === undefined) {
      return next(new AppError('Both latitude and longitude must be provided together to update location', 400));
    }
    const parsedLat = Number(latitude);
    const parsedLng = Number(longitude);
    if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      return next(new AppError('Latitude must be between -90 and +90 degrees', 400));
    }
    if (isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      return next(new AppError('Longitude must be between -180 and +180 degrees', 400));
    }
    req.body.location = {
      type: 'Point',
      coordinates: [parsedLng, parsedLat]
    };
    delete req.body.latitude;
    delete req.body.longitude;
  }

  // Charger Type
  if (chargerType !== undefined) {
    const normalizedChargerType = typeof chargerType === 'string' ? chargerType.toUpperCase().trim() : '';
    if (!CHARGER_TYPES.includes(normalizedChargerType)) {
      return next(new AppError(`Invalid charger type '${chargerType}'. Allowed: ${CHARGER_TYPES.join(', ')}`, 400));
    }
    req.body.chargerType = normalizedChargerType;
  }

  // Connector Type
  if (connectorType !== undefined) {
    const normalizedConnectorType = typeof connectorType === 'string' ? connectorType.toUpperCase().trim() : '';
    if (!CONNECTOR_TYPES.includes(normalizedConnectorType)) {
      return next(new AppError(`Invalid connector type '${connectorType}'. Allowed: ${CONNECTOR_TYPES.join(', ')}`, 400));
    }
    req.body.connectorType = normalizedConnectorType;
  }

  // Power Output
  if (powerOutput !== undefined) {
    const parsedPower = Number(powerOutput);
    if (isNaN(parsedPower) || parsedPower <= 0) {
      return next(new AppError('Power output must be a positive number (> 0 kW)', 400));
    }
    req.body.powerOutput = parsedPower;
  }

  // Charging Speed
  if (chargingSpeed !== undefined) {
    const normalizedSpeed = typeof chargingSpeed === 'string' ? chargingSpeed.toUpperCase().trim() : '';
    if (!CHARGING_SPEEDS.includes(normalizedSpeed)) {
      return next(new AppError(`Invalid charging speed '${chargingSpeed}'. Allowed: ${CHARGING_SPEEDS.join(', ')}`, 400));
    }
    req.body.chargingSpeed = normalizedSpeed;
  }

  // Pricing
  if (pricing !== undefined) {
    if (typeof pricing !== 'object' || pricing === null) {
      return next(new AppError('Pricing must be an object', 400));
    }
    const updatePricing = {};
    if (pricing.amount !== undefined) {
      const parsedAmount = Number(pricing.amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return next(new AppError('Pricing amount must be a positive number (> 0)', 400));
      }
      updatePricing.amount = parsedAmount;
    }
    if (pricing.type !== undefined) {
      const pType = typeof pricing.type === 'string' ? pricing.type.toUpperCase().trim() : '';
      if (!PRICING_TYPES.includes(pType)) {
        return next(new AppError(`Invalid pricing type '${pricing.type}'. Allowed: ${PRICING_TYPES.join(', ')}`, 400));
      }
      updatePricing.type = pType;
    }
    if (pricing.currency !== undefined) {
      updatePricing.currency = typeof pricing.currency === 'string' ? pricing.currency.trim().toUpperCase() : 'INR';
    }
    req.body.pricing = updatePricing;
  }

  // Amenities
  if (amenities !== undefined) {
    if (!Array.isArray(amenities)) {
      return next(new AppError('Amenities must be an array of strings', 400));
    }
    req.body.amenities = amenities
      .filter((item) => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }

  // Images
  if (images !== undefined) {
    if (!Array.isArray(images)) {
      return next(new AppError('Images must be an array', 400));
    }
    req.body.images = images
      .map((img) => {
        if (typeof img === 'string') return { url: img.trim(), caption: '' };
        if (typeof img === 'object' && img?.url) {
          return { url: String(img.url).trim(), caption: img.caption ? String(img.caption).trim() : '' };
        }
        return null;
      })
      .filter(Boolean);
  }

  // Strip protected / privileged fields strictly
  delete req.body.host;
  delete req.body._id;
  delete req.body.verificationStatus;
  delete req.body.adminApproval;
  delete req.body.status;
  delete req.body.createdAt;
  delete req.body.updatedAt;

  next();
};

/**
 * Validation middleware for updating charger listing status (ACTIVE <-> UNLISTED)
 */
export const validateUpdateStatus = (req, res, next) => {
  const { status } = req.body;

  if (!status || typeof status !== 'string') {
    return next(new AppError("Listing status is required. Allowed: 'ACTIVE', 'UNLISTED'", 400));
  }

  const normalizedStatus = status.toUpperCase().trim();
  if (!['ACTIVE', 'UNLISTED'].includes(normalizedStatus)) {
    return next(new AppError("Invalid listing status change. Allowed values: 'ACTIVE', 'UNLISTED'", 400));
  }

  req.body.status = normalizedStatus;
  next();
};
