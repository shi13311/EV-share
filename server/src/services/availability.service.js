import { Charger, ChargerSchedule, AvailabilityException, Booking, DAYS_OF_WEEK, TIME_REGEX, validateTimeWindow, validateNoOverlappingWindows } from '../models/index.js';
import { getCache, setCache, invalidateChargerAvailabilityCache } from './cache.service.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../utils/appError.js';
import { logger } from '../utils/logger.js';

const AVAILABILITY_CACHE_TTL = 45; // 45 seconds

/**
 * Convert HH:mm to minutes from midnight
 */
export const timeToMinutes = (timeStr) => {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
};

/**
 * Convert minutes from midnight to HH:mm string
 */
export const minutesToTime = (totalMinutes) => {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

/**
 * Get the day of the week ('monday', 'tuesday', ...) for a given 'YYYY-MM-DD' date string
 */
export const getDayOfWeekForDate = (dateStr) => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayIndex = date.getUTCDay(); // 0 = sunday, 1 = monday, ...
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return days[dayIndex];
};

/**
 * Get local date and time in the specified IANA timezone
 */
export const getChargerLocalNow = (timezone = 'Asia/Kolkata') => {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = formatter.formatToParts(new Date());
    const getVal = (type) => parts.find((p) => p.type === type)?.value;
    const year = getVal('year');
    const month = getVal('month');
    const day = getVal('day');
    const hour = getVal('hour');
    const minute = getVal('minute');

    return {
      dateStr: `${year}-${month}-${day}`,
      timeStr: `${hour}:${minute}`
    };
  } catch (err) {
    logger.warn(`Invalid timezone [${timezone}], falling back to UTC: ${err.message}`);
    const now = new Date();
    return {
      dateStr: now.toISOString().slice(0, 10),
      timeStr: `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`
    };
  }
};

/**
 * Convert local date string (YYYY-MM-DD) and time string (HH:mm) in a specified IANA timezone to a normalized UTC Date
 *
 * @param {string} dateStr - 'YYYY-MM-DD'
 * @param {string} timeStr - 'HH:mm'
 * @param {string} [timezone='Asia/Kolkata'] - IANA timezone identifier
 * @returns {Date} UTC Date object
 */
export const convertLocalToUTC = (dateStr, timeStr, timezone = 'Asia/Kolkata') => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, min] = timeStr.split(':').map(Number);
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, min, 0));

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false
    });

    const parts = formatter.formatToParts(utcGuess);
    const getP = (t) => Number(parts.find((p) => p.type === t)?.value);
    const tzYear = getP('year');
    const tzMonth = getP('month');
    const tzDay = getP('day');
    let tzHour = getP('hour');
    if (tzHour === 24) tzHour = 0;
    const tzMin = getP('minute');
    const tzSec = getP('second');

    const tzAsUtc = Date.UTC(tzYear, tzMonth - 1, tzDay, tzHour, tzMin, tzSec);
    const offset = tzAsUtc - utcGuess.getTime();
    return new Date(utcGuess.getTime() - offset);
  } catch (err) {
    logger.warn(`convertLocalToUTC fallback for timezone [${timezone}]: ${err.message}`);
    return utcGuess;
  }
};

/**
 * Retrieve active booking reservations for a specific charger and date.
 * Returns array of unavailable intervals: [{ startTime: "HH:mm", endTime: "HH:mm" }]
 *
 * @param {string} chargerId - Charger ID
 * @param {string} date - 'YYYY-MM-DD'
 * @returns {Promise<Array<{ startTime: string, endTime: string }>>}
 */
export const getUnavailableBookingIntervals = async (chargerId, date) => {
  try {
    const bookings = await Booking.find({
      charger: chargerId,
      date,
      status: { $in: ['CONFIRMED', 'PENDING'] }
    })
      .select('startTime endTime')
      .lean();

    return bookings || [];
  } catch (err) {
    logger.error(`Error querying unavailable booking intervals for charger [${chargerId}]: ${err.message}`);
    return [];
  }
};

/**
 * Check if a time interval overlaps with any unavailable intervals
 */
const isIntervalBlocked = (slotStartM, slotEndM, unavailableIntervals = []) => {
  return unavailableIntervals.some((interval) => {
    const bStartM = timeToMinutes(interval.startTime);
    const bEndM = timeToMinutes(interval.endTime);
    // Overlap condition: start < bEnd && end > bStart
    return slotStartM < bEndM && slotEndM > bStartM;
  });
};

/**
 * Generate charging slots from operational windows for a specified duration and step
 */
export const generateSlotsForWindows = (windows = [], durationMinutes = 60, stepMinutes = 30) => {
  const slots = [];
  const seen = new Set();

  for (const win of windows) {
    const windowStartM = timeToMinutes(win.startTime);
    const windowEndM = timeToMinutes(win.endTime);

    for (let current = windowStartM; current + durationMinutes <= windowEndM; current += stepMinutes) {
      const slotStart = minutesToTime(current);
      const slotEnd = minutesToTime(current + durationMinutes);
      const key = `${slotStart}-${slotEnd}`;

      if (!seen.has(key)) {
        seen.add(key);
        slots.push({
          startTime: slotStart,
          endTime: slotEnd,
          duration: durationMinutes,
          available: true
        });
      }
    }
  }

  return slots.sort((a, b) => a.startTime.localeCompare(b.startTime));
};

/**
 * Default weekly schedule template
 */
export const getDefaultWeeklySchedule = () => {
  const defaultDay = () => ({
    enabled: true,
    windows: [{ startTime: '09:00', endTime: '18:00' }]
  });
  return {
    monday: defaultDay(),
    tuesday: defaultDay(),
    wednesday: defaultDay(),
    thursday: defaultDay(),
    friday: defaultDay(),
    saturday: defaultDay(),
    sunday: defaultDay()
  };
};

/**
 * Public Driver Availability Inquiry Engine
 *
 * @param {object} params
 * @param {string} params.chargerId - Charger ObjectId
 * @param {string} params.date - YYYY-MM-DD
 * @param {number} [params.duration=60] - Requested duration in minutes
 * @returns {Promise<object>} Availability result with slots
 */
export const getChargerAvailability = async ({ chargerId, date, duration = 60 }) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestError('Date must be in YYYY-MM-DD format');
  }

  const durationNum = parseInt(duration, 10);
  if (isNaN(durationNum) || durationNum <= 0 || durationNum > 1440) {
    throw new BadRequestError('Duration must be a positive integer in minutes up to 1440');
  }

  // 1. Verify Charger exists and is publicly accessible
  const charger = await Charger.findById(chargerId).select('title status verificationStatus pricing');
  if (!charger) {
    throw new NotFoundError('Charger not found');
  }

  if (charger.status !== 'ACTIVE' || charger.verificationStatus !== 'APPROVED') {
    throw new ForbiddenError('Charger is currently inactive or not approved for public availability');
  }

  // 2. Check Cache
  const cacheKey = `evshare:availability:${chargerId}:${date}:${durationNum}`;
  const cachedResult = await getCache(cacheKey);
  if (cachedResult) {
    return cachedResult;
  }

  // 3. Retrieve Schedule (or use default)
  let schedule = await ChargerSchedule.findOne({ charger: chargerId });
  const timezone = schedule?.timezone || 'Asia/Kolkata';
  const weeklySchedule = schedule?.weeklySchedule || getDefaultWeeklySchedule();

  // 4. Calculate Charger local time & check if date is past
  const localNow = getChargerLocalNow(timezone);
  const dayOfWeek = getDayOfWeekForDate(date);

  // If date is before charger's current local date
  if (date < localNow.dateStr) {
    const result = {
      chargerId,
      date,
      dayOfWeek,
      timezone,
      available: false,
      isException: false,
      reason: 'Date is in the past',
      slots: [],
      totalSlots: 0,
      availableSlotsCount: 0
    };
    return result;
  }

  // 5. Check for Date Exception (CLOSED or OPEN overrides)
  const exception = await AvailabilityException.findOne({ charger: chargerId, date });
  let operationalWindows = [];
  let isException = false;
  let exceptionType = null;
  let exceptionReason = '';

  if (exception) {
    isException = true;
    exceptionType = exception.type;
    exceptionReason = exception.reason || '';

    if (exception.type === 'CLOSED') {
      const result = {
        chargerId,
        date,
        dayOfWeek,
        timezone,
        available: false,
        isException: true,
        exceptionType: 'CLOSED',
        reason: exceptionReason || 'Host has marked charger as closed for this date',
        slots: [],
        totalSlots: 0,
        availableSlotsCount: 0
      };
      await setCache(cacheKey, result, AVAILABILITY_CACHE_TTL);
      return result;
    } else if (exception.type === 'OPEN') {
      operationalWindows = exception.windows || [];
    }
  } else {
    // Standard weekly recurring schedule
    const dayConfig = weeklySchedule[dayOfWeek];
    if (!dayConfig || !dayConfig.enabled) {
      const result = {
        chargerId,
        date,
        dayOfWeek,
        timezone,
        available: false,
        isException: false,
        reason: 'Charger is closed on ' + dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1) + 's',
        slots: [],
        totalSlots: 0,
        availableSlotsCount: 0
      };
      await setCache(cacheKey, result, AVAILABILITY_CACHE_TTL);
      return result;
    }
    operationalWindows = dayConfig.windows || [];
  }

  if (operationalWindows.length === 0) {
    const result = {
      chargerId,
      date,
      dayOfWeek,
      timezone,
      available: false,
      isException,
      exceptionType,
      reason: 'No operational windows defined for this date',
      slots: [],
      totalSlots: 0,
      availableSlotsCount: 0
    };
    await setCache(cacheKey, result, AVAILABILITY_CACHE_TTL);
    return result;
  }

  // 6. Generate candidate slots
  const candidateSlots = generateSlotsForWindows(operationalWindows, durationNum, 30);

  // 7. Check bookings/unavailable intervals (Module 7 integration foundation)
  const unavailableIntervals = await getUnavailableBookingIntervals(chargerId, date);

  // 8. Filter slots
  const isToday = date === localNow.dateStr;
  const currentMinutes = timeToMinutes(localNow.timeStr);

  const processedSlots = candidateSlots
    .map((slot) => {
      const slotStartM = timeToMinutes(slot.startTime);
      const slotEndM = timeToMinutes(slot.endTime);

      // Check if slot has already passed today
      if (isToday && slotStartM <= currentMinutes) {
        return null; // Past slot
      }

      // Check if booked / blocked
      const blocked = isIntervalBlocked(slotStartM, slotEndM, unavailableIntervals);
      return {
        ...slot,
        available: !blocked
      };
    })
    .filter(Boolean); // Exclude passed slots

  const availableSlots = processedSlots.filter((s) => s.available);

  const result = {
    chargerId,
    chargerTitle: charger.title,
    date,
    dayOfWeek,
    timezone,
    isException,
    exceptionType,
    exceptionReason,
    pricing: charger.pricing,
    duration: durationNum,
    available: availableSlots.length > 0,
    totalSlots: processedSlots.length,
    availableSlotsCount: availableSlots.length,
    slots: processedSlots
  };

  await setCache(cacheKey, result, AVAILABILITY_CACHE_TTL);
  return result;
};

/**
 * Host: Get configured weekly schedule and timezone for their charger
 */
export const getHostChargerSchedule = async (hostId, chargerId) => {
  const charger = await Charger.findById(chargerId);
  if (!charger) {
    throw new NotFoundError('Charger not found');
  }
  if (charger.host.toString() !== hostId.toString()) {
    throw new ForbiddenError('You are not authorized to view availability for this charger');
  }

  let schedule = await ChargerSchedule.findOne({ charger: chargerId });
  if (!schedule) {
    // Return default template
    schedule = {
      charger: chargerId,
      timezone: 'Asia/Kolkata',
      weeklySchedule: getDefaultWeeklySchedule()
    };
  }

  return schedule;
};

/**
 * Validate schedule data format, windows, and cross-midnight rules
 */
export const validateScheduleData = (weeklySchedule) => {
  if (!weeklySchedule || typeof weeklySchedule !== 'object') {
    throw new BadRequestError('weeklySchedule must be an object');
  }

  for (const day of DAYS_OF_WEEK) {
    const dayConfig = weeklySchedule[day];
    if (dayConfig) {
      if (typeof dayConfig.enabled !== 'boolean') {
        throw new BadRequestError(`Invalid enabled flag for ${day}`);
      }
      if (dayConfig.enabled && Array.isArray(dayConfig.windows)) {
        for (const win of dayConfig.windows) {
          if (!TIME_REGEX.test(win.startTime) || !TIME_REGEX.test(win.endTime)) {
            throw new BadRequestError(`Times in ${day} must be in HH:mm 24-hour format`);
          }
          if (win.startTime >= win.endTime) {
            throw new BadRequestError(`startTime (${win.startTime}) must be strictly earlier than endTime (${win.endTime}) on ${day}. Cross-midnight windows are not supported.`);
          }
        }
        if (!validateNoOverlappingWindows(dayConfig.windows)) {
          throw new BadRequestError(`Windows on ${day} must not overlap`);
        }
      }
    }
  }
};

/**
 * Host: Update or create weekly schedule and timezone
 */
export const updateHostChargerSchedule = async (hostId, chargerId, { timezone, weeklySchedule }) => {
  const charger = await Charger.findById(chargerId);
  if (!charger) {
    throw new NotFoundError('Charger not found');
  }
  if (charger.host.toString() !== hostId.toString()) {
    throw new ForbiddenError('You are not authorized to update availability for this charger');
  }

  if (timezone) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone });
    } catch {
      throw new BadRequestError('Invalid IANA timezone string');
    }
  }

  if (weeklySchedule) {
    validateScheduleData(weeklySchedule);
  }

  let schedule = await ChargerSchedule.findOne({ charger: chargerId });
  if (!schedule) {
    schedule = new ChargerSchedule({
      charger: chargerId,
      timezone: timezone || 'Asia/Kolkata',
      weeklySchedule: weeklySchedule || getDefaultWeeklySchedule()
    });
  } else {
    if (timezone) schedule.timezone = timezone;
    if (weeklySchedule) schedule.weeklySchedule = weeklySchedule;
  }

  await schedule.save();

  // Invalidate availability cache for this charger
  await invalidateChargerAvailabilityCache(chargerId);

  return schedule;
};

/**
 * Host: Get all date exceptions for a charger
 */
export const getHostChargerExceptions = async (hostId, chargerId) => {
  const charger = await Charger.findById(chargerId);
  if (!charger) {
    throw new NotFoundError('Charger not found');
  }
  if (charger.host.toString() !== hostId.toString()) {
    throw new ForbiddenError('You are not authorized to view exceptions for this charger');
  }

  const exceptions = await AvailabilityException.find({ charger: chargerId }).sort({ date: 1 });
  return exceptions;
};

/**
 * Host: Create or update a date-specific availability exception
 */
export const upsertHostException = async (hostId, chargerId, { date, type, windows = [], reason = '' }) => {
  const charger = await Charger.findById(chargerId);
  if (!charger) {
    throw new NotFoundError('Charger not found');
  }
  if (charger.host.toString() !== hostId.toString()) {
    throw new ForbiddenError('You are not authorized to manage exceptions for this charger');
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestError('Date is required and must be in YYYY-MM-DD format');
  }

  if (!['CLOSED', 'OPEN'].includes(type)) {
    throw new BadRequestError('Exception type must be either CLOSED or OPEN');
  }

  if (type === 'OPEN') {
    if (!Array.isArray(windows) || windows.length === 0) {
      throw new BadRequestError('OPEN exceptions must contain at least one operational window');
    }
    for (const win of windows) {
      if (!TIME_REGEX.test(win.startTime) || !TIME_REGEX.test(win.endTime)) {
        throw new BadRequestError('Window times must be in HH:mm 24-hour format');
      }
      if (win.startTime >= win.endTime) {
        throw new BadRequestError(`startTime (${win.startTime}) must be strictly earlier than endTime (${win.endTime}). Cross-midnight windows are not supported.`);
      }
    }
    if (!validateNoOverlappingWindows(windows)) {
      throw new BadRequestError('Exception windows must not overlap');
    }
  }

  const exception = await AvailabilityException.findOneAndUpdate(
    { charger: chargerId, date },
    {
      charger: chargerId,
      date,
      type,
      windows: type === 'OPEN' ? windows : [],
      reason: reason || ''
    },
    { new: true, upsert: true, runValidators: true }
  );

  // Invalidate availability cache for this charger
  await invalidateChargerAvailabilityCache(chargerId);

  return exception;
};

/**
 * Host: Delete a date-specific availability exception
 */
export const deleteHostException = async (hostId, chargerId, exceptionId) => {
  const charger = await Charger.findById(chargerId);
  if (!charger) {
    throw new NotFoundError('Charger not found');
  }
  if (charger.host.toString() !== hostId.toString()) {
    throw new ForbiddenError('You are not authorized to delete exceptions for this charger');
  }

  const exception = await AvailabilityException.findOneAndDelete({
    _id: exceptionId,
    charger: chargerId
  });

  if (!exception) {
    throw new NotFoundError('Availability exception not found');
  }

  // Invalidate availability cache for this charger
  await invalidateChargerAvailabilityCache(chargerId);

  return { message: 'Availability exception deleted successfully' };
};
