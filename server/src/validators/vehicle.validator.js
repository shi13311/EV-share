import { AppError } from '../utils/appError.js';
import { CONNECTOR_TYPES, CHARGING_TYPES } from '../models/vehicle.model.js';

/**
 * Validation middleware for adding a new vehicle
 */
export const validateCreateVehicle = (req, res, next) => {
  // Support simplified vehicle input: Vehicle Name / Model combined
  if (req.body.vehicleName && (!req.body.make || !req.body.model)) {
    const parts = req.body.vehicleName.trim().split(' ');
    req.body.make = req.body.make || parts[0] || 'EV';
    req.body.model = req.body.model || (parts.length > 1 ? parts.slice(1).join(' ') : 'Electric');
  }

  // Make registration number optional: auto-generate standard plate if omitted
  if (!req.body.registrationNumber || typeof req.body.registrationNumber !== 'string' || !req.body.registrationNumber.trim()) {
    req.body.registrationNumber = `EV-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  // Make battery capacity optional: default to 50 kWh if omitted or empty
  if (
    req.body.batteryCapacity === undefined ||
    req.body.batteryCapacity === null ||
    req.body.batteryCapacity === ''
  ) {
    req.body.batteryCapacity = 50;
  }

  const {
    make,
    model,
    variant,
    registrationNumber,
    batteryCapacity,
    connectorType,
    chargingType,
    year
  } = req.body;

  // Make validation
  if (!make || typeof make !== 'string' || !make.trim()) {
    return next(new AppError('Vehicle make is required (e.g. Tata, MG, Tesla)', 400));
  }

  // Model validation
  if (!model || typeof model !== 'string' || !model.trim()) {
    return next(new AppError('Vehicle model is required (e.g. Nexon EV, ZS EV)', 400));
  }

  // Registration number validation
  if (!registrationNumber || typeof registrationNumber !== 'string' || !registrationNumber.trim()) {
    return next(new AppError('Vehicle registration number is required', 400));
  }

  // Battery capacity validation
  const capacityNum = Number(batteryCapacity);
  if (isNaN(capacityNum) || capacityNum <= 0) {
    return next(new AppError('Battery capacity must be a positive number (> 0 kWh)', 400));
  }

  // Connector type validation
  if (!connectorType || typeof connectorType !== 'string') {
    return next(new AppError(`Connector type is required. Allowed: ${CONNECTOR_TYPES.join(', ')}`, 400));
  }
  const normalizedConnector = connectorType.toUpperCase().trim();
  if (!CONNECTOR_TYPES.includes(normalizedConnector)) {
    return next(new AppError(`Invalid connector type '${connectorType}'. Allowed: ${CONNECTOR_TYPES.join(', ')}`, 400));
  }

  // Charging type validation
  let normalizedCharging = 'AC';
  if (chargingType) {
    normalizedCharging = chargingType.toUpperCase().trim();
    if (!CHARGING_TYPES.includes(normalizedCharging)) {
      return next(new AppError(`Invalid charging type '${chargingType}'. Allowed: ${CHARGING_TYPES.join(', ')}`, 400));
    }
  }

  // Year validation (optional)
  let parsedYear = null;
  if (year !== undefined && year !== null && year !== '') {
    parsedYear = Number(year);
    const maxYear = new Date().getFullYear() + 2;
    if (isNaN(parsedYear) || parsedYear < 1990 || parsedYear > maxYear) {
      return next(new AppError(`Year must be between 1990 and ${maxYear}`, 400));
    }
  }

  // Sanitize and normalize fields
  req.body.make = make.trim();
  req.body.model = model.trim();
  req.body.variant = typeof variant === 'string' ? variant.trim() : '';
  req.body.registrationNumber = registrationNumber.trim().toUpperCase().replace(/\s+/g, '');
  req.body.batteryCapacity = capacityNum;
  req.body.connectorType = normalizedConnector;
  req.body.chargingType = normalizedCharging;
  req.body.year = parsedYear;

  // Strict ownership protection: Never allow user or _id override
  delete req.body.user;
  delete req.body._id;

  next();
};

/**
 * Validation middleware for updating a vehicle
 */
export const validateUpdateVehicle = (req, res, next) => {
  const {
    make,
    model,
    variant,
    registrationNumber,
    batteryCapacity,
    connectorType,
    chargingType,
    year
  } = req.body;

  if (make !== undefined) {
    if (typeof make !== 'string' || !make.trim()) {
      return next(new AppError('Make cannot be empty', 400));
    }
    req.body.make = make.trim();
  }

  if (model !== undefined) {
    if (typeof model !== 'string' || !model.trim()) {
      return next(new AppError('Model cannot be empty', 400));
    }
    req.body.model = model.trim();
  }

  if (variant !== undefined) {
    req.body.variant = typeof variant === 'string' ? variant.trim() : '';
  }

  if (registrationNumber !== undefined) {
    if (typeof registrationNumber !== 'string' || !registrationNumber.trim()) {
      return next(new AppError('Registration number cannot be empty', 400));
    }
    req.body.registrationNumber = registrationNumber.trim().toUpperCase().replace(/\s+/g, '');
  }

  if (batteryCapacity !== undefined) {
    const capacityNum = Number(batteryCapacity);
    if (isNaN(capacityNum) || capacityNum <= 0) {
      return next(new AppError('Battery capacity must be a positive number (> 0 kWh)', 400));
    }
    req.body.batteryCapacity = capacityNum;
  }

  if (connectorType !== undefined) {
    const normalizedConnector = connectorType.toUpperCase().trim();
    if (!CONNECTOR_TYPES.includes(normalizedConnector)) {
      return next(new AppError(`Invalid connector type '${connectorType}'. Allowed: ${CONNECTOR_TYPES.join(', ')}`, 400));
    }
    req.body.connectorType = normalizedConnector;
  }

  if (chargingType !== undefined) {
    const normalizedCharging = chargingType.toUpperCase().trim();
    if (!CHARGING_TYPES.includes(normalizedCharging)) {
      return next(new AppError(`Invalid charging type '${chargingType}'. Allowed: ${CHARGING_TYPES.join(', ')}`, 400));
    }
    req.body.chargingType = normalizedCharging;
  }

  if (year !== undefined && year !== null && year !== '') {
    const parsedYear = Number(year);
    const maxYear = new Date().getFullYear() + 2;
    if (isNaN(parsedYear) || parsedYear < 1990 || parsedYear > maxYear) {
      return next(new AppError(`Year must be between 1990 and ${maxYear}`, 400));
    }
    req.body.year = parsedYear;
  }

  // Strict ownership protection
  delete req.body.user;
  delete req.body._id;

  next();
};
