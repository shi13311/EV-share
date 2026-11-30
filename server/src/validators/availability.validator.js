import { AppError } from '../utils/appError.js';
import { DAYS_OF_WEEK, TIME_REGEX, validateNoOverlappingWindows } from '../models/chargerSchedule.model.js';
import { EXCEPTION_TYPES } from '../models/availabilityException.model.js';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate driver availability query parameters: date and duration
 */
export const validateAvailabilityQuery = (req, res, next) => {
  const { date, duration } = req.query;

  if (!date) {
    return next(new AppError('Date query parameter is required (YYYY-MM-DD)', 400));
  }

  if (!DATE_REGEX.test(date)) {
    return next(new AppError('Invalid date format. Expected YYYY-MM-DD', 400));
  }

  if (duration !== undefined && duration !== null && duration !== '') {
    const parsedDuration = parseInt(duration, 10);
    if (isNaN(parsedDuration) || parsedDuration <= 0 || parsedDuration > 1440) {
      return next(new AppError('Duration must be a positive integer in minutes (max 1440)', 400));
    }
    req.query.duration = parsedDuration;
  } else {
    req.query.duration = 60; // default 60 minutes
  }

  next();
};

/**
 * Validate Host schedule update payload
 */
export const validateUpdateSchedule = (req, res, next) => {
  const { timezone, weeklySchedule } = req.body;

  if (timezone !== undefined) {
    if (typeof timezone !== 'string' || !timezone.trim()) {
      return next(new AppError('Timezone must be a non-empty string', 400));
    }
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone.trim() });
      req.body.timezone = timezone.trim();
    } catch {
      return next(new AppError('Invalid IANA timezone string (e.g., "Asia/Kolkata", "UTC")', 400));
    }
  }

  if (weeklySchedule !== undefined) {
    if (!weeklySchedule || typeof weeklySchedule !== 'object' || Array.isArray(weeklySchedule)) {
      return next(new AppError('weeklySchedule must be an object', 400));
    }

    for (const day of DAYS_OF_WEEK) {
      const dayData = weeklySchedule[day];
      if (dayData !== undefined) {
        if (typeof dayData.enabled !== 'boolean') {
          return next(new AppError(`Day ${day}.enabled must be a boolean`, 400));
        }

        if (dayData.enabled && dayData.windows !== undefined) {
          if (!Array.isArray(dayData.windows)) {
            return next(new AppError(`Day ${day}.windows must be an array of time windows`, 400));
          }

          for (const win of dayData.windows) {
            if (!win.startTime || !win.endTime) {
              return next(new AppError(`Each window in ${day} must have startTime and endTime`, 400));
            }
            if (!TIME_REGEX.test(win.startTime) || !TIME_REGEX.test(win.endTime)) {
              return next(new AppError(`Window times in ${day} must be in HH:mm 24-hour format`, 400));
            }
            if (win.startTime >= win.endTime) {
              return next(
                new AppError(
                  `startTime (${win.startTime}) must be strictly earlier than endTime (${win.endTime}) on ${day}. Cross-midnight windows are not supported.`,
                  400
                )
              );
            }
          }

          if (!validateNoOverlappingWindows(dayData.windows)) {
            return next(new AppError(`Time windows on ${day} must not overlap`, 400));
          }
        }
      }
    }
  }

  next();
};

/**
 * Validate Host date exception payload
 */
export const validateUpsertException = (req, res, next) => {
  const { date, type, windows, reason } = req.body;

  if (!date || !DATE_REGEX.test(date)) {
    return next(new AppError('Date is required in YYYY-MM-DD format', 400));
  }

  if (!type || !EXCEPTION_TYPES.includes(type.toUpperCase())) {
    return next(new AppError(`Exception type must be one of: ${EXCEPTION_TYPES.join(', ')}`, 400));
  }

  const normalizedType = type.toUpperCase();
  req.body.type = normalizedType;

  if (normalizedType === 'OPEN') {
    if (!Array.isArray(windows) || windows.length === 0) {
      return next(new AppError('OPEN exceptions must contain at least one operational window', 400));
    }

    for (const win of windows) {
      if (!win.startTime || !win.endTime) {
        return next(new AppError('Each window must have startTime and endTime', 400));
      }
      if (!TIME_REGEX.test(win.startTime) || !TIME_REGEX.test(win.endTime)) {
        return next(new AppError('Window times must be in HH:mm 24-hour format', 400));
      }
      if (win.startTime >= win.endTime) {
        return next(
          new AppError(
            `startTime (${win.startTime}) must be strictly earlier than endTime (${win.endTime}). Cross-midnight windows are not supported.`,
            400
          )
        );
      }
    }

    if (!validateNoOverlappingWindows(windows)) {
      return next(new AppError('Exception windows must not overlap', 400));
    }
  } else {
    // For CLOSED type, windows are not needed
    req.body.windows = [];
  }

  if (reason !== undefined && typeof reason === 'string') {
    if (reason.length > 200) {
      return next(new AppError('Reason cannot exceed 200 characters', 400));
    }
    req.body.reason = reason.trim();
  }

  next();
};
