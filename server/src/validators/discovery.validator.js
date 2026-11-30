import { AppError } from '../utils/appError.js';
import {
  CHARGER_TYPES,
  CONNECTOR_TYPES,
  CHARGING_SPEEDS
} from '../models/charger.model.js';

const ALLOWED_SORTS = ['nearest', 'price_asc', 'price_desc', 'power_desc'];

/**
 * Validation middleware for public charger discovery queries
 */
export const validateDiscoveryQuery = (req, res, next) => {
  const {
    latitude,
    longitude,
    radius,
    limit,
    page,
    chargerType,
    connectorType,
    chargingSpeed,
    minPrice,
    maxPrice,
    minPower,
    maxPower,
    sort
  } = req.query;

  // Clean empty strings
  if (latitude === '') delete req.query.latitude;
  if (longitude === '') delete req.query.longitude;
  if (radius === '') delete req.query.radius;
  if (limit === '') delete req.query.limit;
  if (page === '') delete req.query.page;

  // Latitude validation
  if (req.query.latitude !== undefined) {
    const lat = Number(req.query.latitude);
    if (isNaN(lat) || lat < -90 || lat > 90) {
      return next(new AppError('Invalid latitude. Must be a number between -90 and 90 degrees.', 400));
    }
    req.query.latitude = lat;
  }

  // Longitude validation
  if (req.query.longitude !== undefined) {
    const lng = Number(req.query.longitude);
    if (isNaN(lng) || lng < -180 || lng > 180) {
      return next(new AppError('Invalid longitude. Must be a number between -180 and 180 degrees.', 400));
    }
    req.query.longitude = lng;
  }

  // Both coordinates must be present if either is supplied
  if (
    (req.query.latitude !== undefined && req.query.longitude === undefined) ||
    (req.query.latitude === undefined && req.query.longitude !== undefined)
  ) {
    return next(new AppError('Both latitude and longitude must be provided together for geospatial search.', 400));
  }

  // Radius validation (max 100 km)
  if (radius !== undefined) {
    const rad = Number(radius);
    if (isNaN(rad) || rad <= 0) {
      return next(new AppError('Radius must be a positive number in kilometers.', 400));
    }
    if (rad > 100) {
      return next(new AppError('Radius cannot exceed maximum of 100 kilometers.', 400));
    }
    req.query.radius = rad;
  }

  // Limit validation (max 50)
  if (limit !== undefined) {
    const lim = Number(limit);
    if (isNaN(lim) || lim <= 0) {
      return next(new AppError('Limit must be a positive number.', 400));
    }
    if (lim > 50) {
      return next(new AppError('Limit exceeds maximum allowed of 50 items per page.', 400));
    }
    req.query.limit = lim;
  }

  // Page validation
  if (page !== undefined) {
    const pg = Number(page);
    if (isNaN(pg) || pg < 1) {
      return next(new AppError('Page must be a positive integer starting at 1.', 400));
    }
    req.query.page = pg;
  }

  // Enum filters validation
  if (chargerType) {
    const norm = chargerType.toUpperCase().trim();
    if (!CHARGER_TYPES.includes(norm)) {
      return next(new AppError(`Invalid chargerType filter. Allowed: ${CHARGER_TYPES.join(', ')}`, 400));
    }
    req.query.chargerType = norm;
  }

  if (connectorType) {
    const norm = connectorType.toUpperCase().trim();
    if (!CONNECTOR_TYPES.includes(norm)) {
      return next(new AppError(`Invalid connectorType filter. Allowed: ${CONNECTOR_TYPES.join(', ')}`, 400));
    }
    req.query.connectorType = norm;
  }

  if (chargingSpeed) {
    const norm = chargingSpeed.toUpperCase().trim();
    if (!CHARGING_SPEEDS.includes(norm)) {
      return next(new AppError(`Invalid chargingSpeed filter. Allowed: ${CHARGING_SPEEDS.join(', ')}`, 400));
    }
    req.query.chargingSpeed = norm;
  }

  // Price ranges
  if (minPrice !== undefined) {
    const p = Number(minPrice);
    if (isNaN(p) || p < 0) {
      return next(new AppError('minPrice must be a non-negative number.', 400));
    }
    req.query.minPrice = p;
  }

  if (maxPrice !== undefined) {
    const p = Number(maxPrice);
    if (isNaN(p) || p < 0) {
      return next(new AppError('maxPrice must be a non-negative number.', 400));
    }
    req.query.maxPrice = p;
  }

  // Power ranges
  if (minPower !== undefined) {
    const p = Number(minPower);
    if (isNaN(p) || p < 0) {
      return next(new AppError('minPower must be a non-negative number.', 400));
    }
    req.query.minPower = p;
  }

  if (maxPower !== undefined) {
    const p = Number(maxPower);
    if (isNaN(p) || p < 0) {
      return next(new AppError('maxPower must be a non-negative number.', 400));
    }
    req.query.maxPower = p;
  }

  // Sort validation
  if (sort) {
    const norm = sort.toLowerCase().trim();
    if (!ALLOWED_SORTS.includes(norm)) {
      return next(new AppError(`Invalid sort option. Allowed: ${ALLOWED_SORTS.join(', ')}`, 400));
    }
    req.query.sort = norm;
  }

  next();
};
