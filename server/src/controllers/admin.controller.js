import adminService from '../services/admin.service.js';

export const getMetrics = async (req, res, next) => {
  try {
    const metrics = await adminService.getDashboardMetrics(req.query);
    res.status(200).json({
      status: 'success',
      data: metrics
    });
  } catch (err) {
    next(err);
  }
};

export const getUsers = async (req, res, next) => {
  try {
    const data = await adminService.getUsers(req.query);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const getUserDetails = async (req, res, next) => {
  try {
    const data = await adminService.getUserDetails(req.params.id);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const suspendUser = async (req, res, next) => {
  try {
    const result = await adminService.suspendUser({
      userId: req.params.id,
      adminId: req.user._id,
      reason: req.body.reason,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const reactivateUser = async (req, res, next) => {
  try {
    const result = await adminService.reactivateUser({
      userId: req.params.id,
      adminId: req.user._id,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const getChargers = async (req, res, next) => {
  try {
    const data = await adminService.getChargers(req.query);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const getChargerDetails = async (req, res, next) => {
  try {
    const data = await adminService.getChargerDetails(req.params.id);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const approveCharger = async (req, res, next) => {
  try {
    const result = await adminService.approveCharger({
      chargerId: req.params.id,
      adminId: req.user._id,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const rejectCharger = async (req, res, next) => {
  try {
    const result = await adminService.rejectCharger({
      chargerId: req.params.id,
      adminId: req.user._id,
      reason: req.body.reason,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const unlistCharger = async (req, res, next) => {
  try {
    const result = await adminService.unlistCharger({
      chargerId: req.params.id,
      adminId: req.user._id,
      reason: req.body.reason,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const listCharger = async (req, res, next) => {
  try {
    const result = await adminService.listCharger({
      chargerId: req.params.id,
      adminId: req.user._id,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const getBookings = async (req, res, next) => {
  try {
    const data = await adminService.getBookings(req.query);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const getBookingDetails = async (req, res, next) => {
  try {
    const data = await adminService.getBookingDetails(req.params.id);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const cancelBooking = async (req, res, next) => {
  try {
    const result = await adminService.cancelBookingByAdmin({
      bookingId: req.params.id,
      adminId: req.user._id,
      reason: req.body.reason,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const getPayments = async (req, res, next) => {
  try {
    const data = await adminService.getPayments(req.query);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const getPaymentDetails = async (req, res, next) => {
  try {
    const data = await adminService.getPaymentDetails(req.params.id);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const refundPayment = async (req, res, next) => {
  try {
    const result = await adminService.refundPaymentByAdmin({
      paymentId: req.params.id,
      amount: req.body.amount,
      reason: req.body.reason,
      adminId: req.user._id,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const getReviews = async (req, res, next) => {
  try {
    const data = await adminService.getReviews(req.query);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const moderateReview = async (req, res, next) => {
  try {
    const result = await adminService.moderateReview({
      reviewId: req.params.id,
      status: req.body.status,
      adminId: req.user._id,
      reason: req.body.reason,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const getReports = async (req, res, next) => {
  try {
    const data = await adminService.getReports(req.query);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const resolveReport = async (req, res, next) => {
  try {
    const result = await adminService.resolveReport({
      reportId: req.params.id,
      actionTaken: req.body.actionTaken,
      adminId: req.user._id,
      note: req.body.note,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const dismissReport = async (req, res, next) => {
  try {
    const result = await adminService.dismissReport({
      reportId: req.params.id,
      adminId: req.user._id,
      note: req.body.note,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export const getAuditLogs = async (req, res, next) => {
  try {
    const data = await adminService.getAuditLogs(req.query);
    res.status(200).json({
      status: 'success',
      data
    });
  } catch (err) {
    next(err);
  }
};

export const broadcastNotification = async (req, res, next) => {
  try {
    const result = await adminService.broadcastNotification({
      title: req.body.title,
      message: req.body.message,
      scope: req.body.scope,
      targetRole: req.body.targetRole,
      userIds: req.body.userIds,
      priority: req.body.priority,
      adminId: req.user._id,
      req
    });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

export default {
  getMetrics,
  getUsers,
  getUserDetails,
  suspendUser,
  reactivateUser,
  getChargers,
  getChargerDetails,
  approveCharger,
  rejectCharger,
  unlistCharger,
  listCharger,
  getBookings,
  getBookingDetails,
  cancelBooking,
  getPayments,
  getPaymentDetails,
  refundPayment,
  getReviews,
  moderateReview,
  getReports,
  resolveReport,
  dismissReport,
  getAuditLogs,
  broadcastNotification
};
