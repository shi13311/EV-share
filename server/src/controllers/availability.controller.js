import {
  getChargerAvailability,
  getHostChargerSchedule,
  updateHostChargerSchedule,
  getHostChargerExceptions,
  upsertHostException,
  deleteHostException
} from '../services/availability.service.js';

/**
 * Public Driver Availability Inquiry
 * GET /api/chargers/:id/availability?date=YYYY-MM-DD&duration=60
 */
export const getChargerAvailabilityHandler = async (req, res, next) => {
  try {
    const { id: chargerId } = req.params;
    const { date, duration } = req.query;

    const availability = await getChargerAvailability({
      chargerId,
      date,
      duration
    });

    res.status(200).json({
      success: true,
      data: availability
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host: Get weekly schedule and timezone for their charger
 * GET /api/host/chargers/:id/availability
 */
export const getHostScheduleHandler = async (req, res, next) => {
  try {
    const { id: chargerId } = req.params;
    const hostId = req.user._id;

    const schedule = await getHostChargerSchedule(hostId, chargerId);

    res.status(200).json({
      success: true,
      data: schedule
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host: Update weekly schedule and timezone
 * PATCH /api/host/chargers/:id/availability
 */
export const updateHostScheduleHandler = async (req, res, next) => {
  try {
    const { id: chargerId } = req.params;
    const hostId = req.user._id;

    const schedule = await updateHostChargerSchedule(hostId, chargerId, req.body);

    res.status(200).json({
      success: true,
      message: 'Charger availability schedule updated successfully',
      data: schedule
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host: Get date exceptions for charger
 * GET /api/host/chargers/:id/availability/exceptions
 */
export const getHostExceptionsHandler = async (req, res, next) => {
  try {
    const { id: chargerId } = req.params;
    const hostId = req.user._id;

    const exceptions = await getHostChargerExceptions(hostId, chargerId);

    res.status(200).json({
      success: true,
      count: exceptions.length,
      data: exceptions
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host: Create or update a date exception
 * POST /api/host/chargers/:id/availability/exceptions
 */
export const upsertHostExceptionHandler = async (req, res, next) => {
  try {
    const { id: chargerId } = req.params;
    const hostId = req.user._id;

    const exception = await upsertHostException(hostId, chargerId, req.body);

    res.status(201).json({
      success: true,
      message: 'Availability exception saved successfully',
      data: exception
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host: Delete a date exception
 * DELETE /api/host/chargers/:id/availability/exceptions/:exceptionId
 */
export const deleteHostExceptionHandler = async (req, res, next) => {
  try {
    const { id: chargerId, exceptionId } = req.params;
    const hostId = req.user._id;

    const result = await deleteHostException(hostId, chargerId, exceptionId);

    res.status(200).json({
      success: true,
      message: result.message
    });
  } catch (error) {
    next(error);
  }
};
