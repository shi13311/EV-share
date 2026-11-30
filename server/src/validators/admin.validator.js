import mongoose from 'mongoose';
import { BadRequestError } from '../utils/appError.js';

export const validateAdminPaginationQuery = (req, res, next) => {
  const { page, limit } = req.query;

  if (page !== undefined) {
    const pageNum = Number(page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      return next(new BadRequestError('Page must be a positive integer greater than 0'));
    }
  }

  if (limit !== undefined) {
    const limitNum = Number(limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {
      return next(new BadRequestError('Limit must be an integer between 1 and 100'));
    }
  }

  next();
};

export const validateSuspendUser = (req, res, next) => {
  const { reason } = req.body;
  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
    return next(new BadRequestError('Reason must be a string up to 500 characters'));
  }
  next();
};

export const validateRejectCharger = (req, res, next) => {
  const { reason } = req.body;
  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
    return next(new BadRequestError('Rejection reason must be a string up to 500 characters'));
  }
  next();
};

export const validateUnlistCharger = (req, res, next) => {
  const { reason } = req.body;
  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
    return next(new BadRequestError('Unlist reason must be a string up to 500 characters'));
  }
  next();
};

export const validateAdminCancelBooking = (req, res, next) => {
  const { reason } = req.body;
  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
    return next(new BadRequestError('Cancellation reason must be a string up to 500 characters'));
  }
  next();
};

export const validateAdminRefund = (req, res, next) => {
  const { amount, reason } = req.body;

  if (amount !== undefined) {
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return next(new BadRequestError('Refund amount must be a positive number'));
    }
  }

  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
    return next(new BadRequestError('Refund reason must be a string up to 500 characters'));
  }

  next();
};

export const validateModerateReview = (req, res, next) => {
  const { status, reason } = req.body;
  const allowed = ['PUBLISHED', 'HIDDEN', 'REMOVED'];

  if (!status || !allowed.includes(status.toUpperCase())) {
    return next(new BadRequestError(`Status is required and must be one of: ${allowed.join(', ')}`));
  }

  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
    return next(new BadRequestError('Moderation reason must be a string up to 500 characters'));
  }

  next();
};

export const validateResolveReport = (req, res, next) => {
  const { actionTaken, note } = req.body;
  const allowedActions = ['NO_ACTION', 'HIDE_REVIEW', 'REMOVE_REVIEW'];

  if (actionTaken && !allowedActions.includes(actionTaken.toUpperCase())) {
    return next(new BadRequestError(`Action taken must be one of: ${allowedActions.join(', ')}`));
  }

  if (note !== undefined && (typeof note !== 'string' || note.length > 500)) {
    return next(new BadRequestError('Resolution note must be a string up to 500 characters'));
  }

  next();
};

export const validateBroadcastNotification = (req, res, next) => {
  const { title, message, scope, targetRole, priority } = req.body;

  if (!title || typeof title !== 'string' || title.trim().length === 0 || title.length > 150) {
    return next(new BadRequestError('Title is required and must not exceed 150 characters'));
  }

  if (!message || typeof message !== 'string' || message.trim().length === 0 || message.length > 1000) {
    return next(new BadRequestError('Message is required and must not exceed 1000 characters'));
  }

  if (scope && !['all', 'role', 'users'].includes(scope)) {
    return next(new BadRequestError('Scope must be one of: all, role, users'));
  }

  if (scope === 'role' && (!targetRole || !['driver', 'host'].includes(targetRole.toLowerCase()))) {
    return next(new BadRequestError('When scope is role, targetRole must be either driver or host'));
  }

  if (priority && !['LOW', 'MEDIUM', 'HIGH'].includes(priority.toUpperCase())) {
    return next(new BadRequestError('Priority must be one of: LOW, MEDIUM, HIGH'));
  }

  next();
};
