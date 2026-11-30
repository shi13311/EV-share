import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import http from 'http';
import app from '../src/app.js';
import {
  User,
  Vehicle,
  Charger,
  ChargerSchedule,
  Booking,
  Payment,
  Review,
  ReviewReport,
  Notification,
  AdminLog
} from '../src/models/index.js';
import { config } from '../src/config/env.js';

let mongoServer;
let server;
let baseUrl;

const runTests = async () => {
  console.log('--- STARTING MODULE 11 TEST SUITE: COMPLETE ADMIN DASHBOARD + CONTROLS ---');

  // 1. Setup in-memory MongoDB
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);

  // 2. Start HTTP server
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}/api`;

  let passed = 0;
  let total = 0;

  const assert = (condition, testName) => {
    total++;
    if (condition) {
      console.log(`  ✓ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ [FAIL] ${testName}`);
    }
  };

  try {
    // Helper to register & login a user
    let phoneCounter = 1000;
    const createTestUser = async (name, email, password, role) => {
      phoneCounter++;
      const registrationRole = role === 'admin' ? 'driver' : role;
      const registrationPayload = {
        name,
        email,
        mobile: `+91987654${phoneCounter}`,
        password,
        confirmPassword: password,
        role: registrationRole,
        ...(registrationRole === 'driver' && {
          vehicleName: 'Tata Nexon EV',
          connectorType: 'CCS2'
        }),
        ...(registrationRole === 'host' && {
          chargerLocation: '100 Admin Hub Avenue, Mumbai',
          availableConnectors: ['CCS2', 'TYPE_2']
        })
      };

      const regRes = await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(registrationPayload)
      });
      const regData = await regRes.json();
      const userId = (regData.data.user._id || regData.data.user.id).toString();

      // If role should be admin, promote in DB before login
      if (role === 'admin') {
        await User.findByIdAndUpdate(userId, { role: 'admin' });
      }

      // Login to obtain cookie with fresh role
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const cookie = loginRes.headers.get('set-cookie');
      const loginData = await loginRes.json();

      return {
        id: userId,
        token: loginData.data.token,
        cookie,
        user: loginData.data.user
      };
    };

    console.log('\n[TEST GROUP 1: RBAC & Security Protection on Admin Endpoints]');
    const driver = await createTestUser('Driver Test', 'driver_mod11@evshare.com', 'Password123!', 'driver');
    const host = await createTestUser('Host Test', 'host_mod11@evshare.com', 'Password123!', 'host');
    const admin = await createTestUser('Admin User', 'admin_mod11@evshare.com', 'AdminPass123!', 'admin');
    const secondaryAdmin = await createTestUser('Second Admin', 'admin2_mod11@evshare.com', 'AdminPass123!', 'admin');

    // 1.1 Unauthenticated access denied
    const unauthRes = await fetch(`${baseUrl}/admin/metrics`);
    assert(unauthRes.status === 401, 'Unauthenticated access to /admin/metrics returns 401 Unauthorized');

    // 1.2 Driver access denied
    const driverRes = await fetch(`${baseUrl}/admin/metrics`, {
      headers: { Cookie: driver.cookie }
    });
    assert(driverRes.status === 403, 'Driver access to /admin/metrics returns 403 Forbidden');

    // 1.3 Host access denied
    const hostRes = await fetch(`${baseUrl}/admin/metrics`, {
      headers: { Cookie: host.cookie }
    });
    assert(hostRes.status === 403, 'Host access to /admin/metrics returns 403 Forbidden');

    // 1.4 Admin access allowed
    const adminRes = await fetch(`${baseUrl}/admin/metrics`, {
      headers: { Cookie: admin.cookie }
    });
    const metricsData = await adminRes.json();
    assert(adminRes.status === 200 && metricsData.status === 'success', 'Admin access to /admin/metrics returns 200 OK');

    // 1.5 Self suspension protection
    const selfSuspendRes = await fetch(`${baseUrl}/admin/users/${admin.id}/suspend`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ reason: 'Self suspension test' })
    });
    assert(selfSuspendRes.status === 400, 'Admin cannot suspend their own admin account (returns 400)');

    // 1.6 Peer admin suspension protection
    const peerSuspendRes = await fetch(`${baseUrl}/admin/users/${secondaryAdmin.id}/suspend`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ reason: 'Suspending fellow admin' })
    });
    assert(peerSuspendRes.status === 403, 'Admin cannot suspend another administrator account (returns 403)');

    console.log('\n[TEST GROUP 2: Dashboard KPI Metrics Aggregation]');
    assert(metricsData.data.users !== undefined && metricsData.data.users.total >= 4, 'KPI returns correct total users count');
    assert(metricsData.data.chargers !== undefined, 'KPI returns chargers summary');
    assert(metricsData.data.bookings !== undefined, 'KPI returns bookings summary');
    assert(metricsData.data.payments !== undefined, 'KPI returns payments financial aggregates');
    assert(metricsData.data.reviews !== undefined, 'KPI returns reviews moderation summary');
    assert(metricsData.data.reports !== undefined, 'KPI returns reports resolution summary');

    console.log('\n[TEST GROUP 3: User Management & Suspension/Reactivation]');
    // 3.1 List users with pagination and role filter
    const listUsersRes = await fetch(`${baseUrl}/admin/users?role=driver`, {
      headers: { Cookie: admin.cookie }
    });
    const listUsersData = await listUsersRes.json();
    assert(listUsersRes.status === 200 && listUsersData.data.users.length >= 1, 'Admin can list users filtered by role');

    // 3.2 Get user details
    const userDetailRes = await fetch(`${baseUrl}/admin/users/${driver.id}`, {
      headers: { Cookie: admin.cookie }
    });
    const userDetailData = await userDetailRes.json();
    assert(userDetailRes.status === 200 && userDetailData.data.user.email === 'driver_mod11@evshare.com', 'Admin can view comprehensive user details');

    // 3.3 Suspend Driver
    const suspendRes = await fetch(`${baseUrl}/admin/users/${driver.id}/suspend`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ reason: 'Terms violation testing' })
    });
    const suspendData = await suspendRes.json();
    assert(suspendRes.status === 200 && suspendData.data.status === 'suspended', 'Admin can suspend user successfully');

    // Check DB and notification
    const suspendedDriver = await User.findById(driver.id);
    assert(suspendedDriver.status === 'suspended', 'User status in DB is updated to suspended');

    const suspendNotification = await Notification.findOne({ recipient: driver.id, type: 'ACCOUNT_SUSPENDED' });
    assert(suspendNotification !== null, 'ACCOUNT_SUSPENDED in-app notification dispatched to user');

    // Check Audit Log
    const suspendLog = await AdminLog.findOne({ action: 'USER_SUSPENDED', targetUser: driver.id });
    assert(suspendLog !== null && suspendLog.admin.toString() === admin.id, 'AdminLog created for USER_SUSPENDED');

    // Suspended driver cannot access API
    const suspendedReqRes = await fetch(`${baseUrl}/users/profile`, {
      headers: { Cookie: driver.cookie }
    });
    assert(suspendedReqRes.status === 403, 'Suspended user is blocked from making authenticated requests');

    // 3.4 Reactivate Driver
    const reactivateRes = await fetch(`${baseUrl}/admin/users/${driver.id}/reactivate`, {
      method: 'PATCH',
      headers: { Cookie: admin.cookie }
    });
    const reactivateData = await reactivateRes.json();
    assert(reactivateRes.status === 200 && reactivateData.data.status === 'active', 'Admin can reactivate suspended user');

    const reactivatedNotification = await Notification.findOne({ recipient: driver.id, type: 'ACCOUNT_REACTIVATED' });
    assert(reactivatedNotification !== null, 'ACCOUNT_REACTIVATED in-app notification dispatched to user');

    console.log('\n[TEST GROUP 4: Charger Moderation & Lifecycle Controls]');
    // Create charger owned by host
    const charger = await Charger.create({
      title: 'Admin Test Station Fast Charger',
      description: 'Ultra fast charger for moderation test',
      host: host.id,
      address: '42 Admin Blvd',
      city: 'Metropolis',
      state: 'CA',
      postalCode: '90001',
      location: { type: 'Point', coordinates: [-118.2437, 34.0522] },
      chargerType: 'DC_FAST',
      connectorType: 'CCS2',
      powerOutput: 50,
      chargingSpeed: 'RAPID',
      pricing: { type: 'PER_HOUR', amount: 120 },
      status: 'INACTIVE',
      verificationStatus: 'PENDING'
    });

    // 4.1 List chargers
    const chargersListRes = await fetch(`${baseUrl}/admin/chargers?verificationStatus=PENDING`, {
      headers: { Cookie: admin.cookie }
    });
    const chargersListData = await chargersListRes.json();
    assert(chargersListRes.status === 200 && chargersListData.data.chargers.length >= 1, 'Admin can list chargers filtered by verification status');

    // 4.2 Get charger details
    const chargerDetailRes = await fetch(`${baseUrl}/admin/chargers/${charger._id}`, {
      headers: { Cookie: admin.cookie }
    });
    const chargerDetailData = await chargerDetailRes.json();
    assert(chargerDetailRes.status === 200 && chargerDetailData.data.charger.title === charger.title, 'Admin can view charger details');

    // 4.3 Approve Charger
    const approveRes = await fetch(`${baseUrl}/admin/chargers/${charger._id}/approve`, {
      method: 'PATCH',
      headers: { Cookie: admin.cookie }
    });
    const approveData = await approveRes.json();
    assert(approveRes.status === 200 && approveData.data.verificationStatus === 'APPROVED' && approveData.data.status === 'ACTIVE', 'Admin can approve charger listing');

    const approveNotification = await Notification.findOne({ recipient: host.id, type: 'CHARGER_APPROVED' });
    assert(approveNotification !== null, 'CHARGER_APPROVED notification dispatched to host');

    const approveLog = await AdminLog.findOne({ action: 'CHARGER_APPROVED', entityId: charger._id.toString() });
    assert(approveLog !== null, 'AdminLog created for CHARGER_APPROVED');

    // 4.4 Unlist Charger
    const unlistRes = await fetch(`${baseUrl}/admin/chargers/${charger._id}/unlist`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ reason: 'Maintenance audit unlist' })
    });
    const unlistData = await unlistRes.json();
    assert(unlistRes.status === 200 && unlistData.data.status === 'UNLISTED', 'Admin can unlist an active charger');

    const unlistNotification = await Notification.findOne({ recipient: host.id, type: 'CHARGER_UNLISTED' });
    assert(unlistNotification !== null, 'CHARGER_UNLISTED notification dispatched to host');

    // 4.5 Relist Charger
    const listRes = await fetch(`${baseUrl}/admin/chargers/${charger._id}/list`, {
      method: 'PATCH',
      headers: { Cookie: admin.cookie }
    });
    const listData = await listRes.json();
    assert(listRes.status === 200 && listData.data.status === 'ACTIVE', 'Admin can relist an approved charger');

    // 4.6 Reject Charger
    const rejectRes = await fetch(`${baseUrl}/admin/chargers/${charger._id}/reject`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ reason: 'Electrical safety documentation missing' })
    });
    const rejectData = await rejectRes.json();
    assert(rejectRes.status === 200 && rejectData.data.verificationStatus === 'REJECTED', 'Admin can reject a charger');

    const rejectNotification = await Notification.findOne({ recipient: host.id, type: 'CHARGER_REJECTED' });
    assert(rejectNotification !== null, 'CHARGER_REJECTED notification dispatched to host');

    console.log('\n[TEST GROUP 5: Booking Management & Admin Cancellation]');
    // Re-approve charger for booking
    charger.verificationStatus = 'APPROVED';
    charger.status = 'ACTIVE';
    await charger.save();

    // Create a vehicle for the driver
    const vehicle = await Vehicle.create({
      user: driver.id,
      make: 'Tesla',
      model: 'Model 3',
      year: 2023,
      registrationNumber: 'DL01AB9999',
      connectorType: 'CCS2',
      batteryCapacity: 75
    });

    const startAt = new Date(Date.now() + 3600000 * 24);
    const endAt = new Date(startAt.getTime() + 3600000 * 2);

    const booking = await Booking.create({
      bookingCode: 'EVS-TEST01',
      driver: driver.id,
      host: host.id,
      charger: charger._id,
      vehicle: vehicle._id,
      date: '2026-10-15',
      startTime: '10:00',
      endTime: '12:00',
      durationMinutes: 120,
      startAt,
      endAt,
      status: 'CONFIRMED',
      pricingSnapshot: {
        pricingType: 'PER_HOUR',
        amount: 240,
        subtotal: 240,
        platformFee: 24,
        totalAmount: 264
      },
      chargerSnapshot: {
        title: charger.title,
        address: charger.address,
        city: charger.city,
        connectorType: charger.connectorType,
        chargerType: charger.chargerType,
        powerOutput: charger.powerOutput
      },
      vehicleSnapshot: {
        make: vehicle.make,
        model: vehicle.model,
        registrationNumber: vehicle.registrationNumber,
        connectorType: vehicle.connectorType
      },
      paymentStatus: 'PAID'
    });

    // 5.1 Admin can list bookings
    const bookingsListRes = await fetch(`${baseUrl}/admin/bookings`, {
      headers: { Cookie: admin.cookie }
    });
    const bookingsListData = await bookingsListRes.json();
    assert(bookingsListRes.status === 200 && bookingsListData.data.bookings.length >= 1, 'Admin can list platform bookings');

    // 5.2 Admin can get booking details
    const bookingDetailRes = await fetch(`${baseUrl}/admin/bookings/${booking._id}`, {
      headers: { Cookie: admin.cookie }
    });
    const bookingDetailData = await bookingDetailRes.json();
    assert(bookingDetailRes.status === 200 && bookingDetailData.data.booking._id.toString() === booking._id.toString(), 'Admin can get detailed booking view');

    // 5.3 Admin cancels booking
    const cancelRes = await fetch(`${baseUrl}/admin/bookings/${booking._id}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ reason: 'Admin emergency electrical shutdown' })
    });
    const cancelData = await cancelRes.json();
    assert(cancelRes.status === 200 && cancelData.data.status === 'CANCELLED', 'Admin can cancel booking');

    const cancelBookingLog = await AdminLog.findOne({ action: 'BOOKING_CANCELLED', entityId: booking._id.toString() });
    assert(cancelBookingLog !== null, 'AdminLog created for BOOKING_CANCELLED');

    console.log('\n[TEST GROUP 6: Payment & Refund Management]');
    // Create a Payment
    const payment = await Payment.create({
      booking: booking._id,
      driver: driver.id,
      host: host.id,
      charger: charger._id,
      amount: 264,
      currency: 'INR',
      status: 'PAID',
      provider: 'RAZORPAY',
      providerOrderId: 'order_test_999',
      providerPaymentId: 'pay_test_999',
      paidAt: new Date()
    });

    // 6.1 List payments
    const paymentsListRes = await fetch(`${baseUrl}/admin/payments`, {
      headers: { Cookie: admin.cookie }
    });
    const paymentsListData = await paymentsListRes.json();
    assert(paymentsListRes.status === 200 && paymentsListData.data.payments.length >= 1, 'Admin can list payments');

    // 6.2 Get payment details
    const paymentDetailRes = await fetch(`${baseUrl}/admin/payments/${payment._id}`, {
      headers: { Cookie: admin.cookie }
    });
    const paymentDetailData = await paymentDetailRes.json();
    assert(paymentDetailRes.status === 200 && paymentDetailData.data.amount === 264, 'Admin can view payment details');

    // 6.3 Process Refund via Admin
    const refundRes = await fetch(`${baseUrl}/admin/payments/${payment._id}/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ amount: 264, reason: 'Full admin refund for cancelled session' })
    });
    const refundData = await refundRes.json();
    assert(refundRes.status === 200 && refundData.data.payment.status === 'REFUNDED', 'Admin can process refund successfully');

    const refundLog = await AdminLog.findOne({ action: 'PAYMENT_REFUNDED', entityId: payment._id.toString() });
    assert(refundLog !== null, 'AdminLog created for PAYMENT_REFUNDED');

    console.log('\n[TEST GROUP 7: Review & Report Moderation]');
    // Create a Review
    const review = await Review.create({
      booking: booking._id,
      driver: driver.id,
      host: host.id,
      charger: charger._id,
      rating: 1,
      title: 'Terrible Experience',
      comment: 'Offensive language and inappropriate behavior occurred here.',
      status: 'PUBLISHED'
    });

    // Create a Report on this review
    const report = await ReviewReport.create({
      review: review._id,
      reporter: host.id,
      reason: 'ABUSE',
      description: 'Review contains false abusive claims',
      status: 'OPEN'
    });

    // 7.1 List reviews
    const reviewsListRes = await fetch(`${baseUrl}/admin/reviews`, {
      headers: { Cookie: admin.cookie }
    });
    const reviewsListData = await reviewsListRes.json();
    assert(reviewsListRes.status === 200 && reviewsListData.data.reviews.length >= 1, 'Admin can list reviews');

    // 7.2 Moderate Review (Hide)
    const moderateRes = await fetch(`${baseUrl}/admin/reviews/${review._id}/moderate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ status: 'HIDDEN', reason: 'Abusive language moderation' })
    });
    const moderateData = await moderateRes.json();
    assert(moderateRes.status === 200 && moderateData.data.status === 'HIDDEN', 'Admin can moderate review to HIDDEN');

    // 7.3 List reports
    const reportsListRes = await fetch(`${baseUrl}/admin/reports`, {
      headers: { Cookie: admin.cookie }
    });
    const reportsListData = await reportsListRes.json();
    assert(reportsListRes.status === 200 && reportsListData.data.reports.length >= 1, 'Admin can list reports');

    // 7.4 Resolve Report
    const resolveReportRes = await fetch(`${baseUrl}/admin/reports/${report._id}/resolve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ actionTaken: 'REMOVE_REVIEW', note: 'Violates platform community standards' })
    });
    const resolveReportData = await resolveReportRes.json();
    assert(resolveReportRes.status === 200 && resolveReportData.data.status === 'RESOLVED', 'Admin can resolve report with action REMOVE_REVIEW');

    const updatedReview = await Review.findById(review._id);
    assert(updatedReview.status === 'REMOVED', 'Review status updated to REMOVED on report resolution');

    // 7.5 Dismiss Report
    const report2 = await ReviewReport.create({
      review: review._id,
      reporter: driver.id,
      reason: 'SPAM',
      description: 'Second report test',
      status: 'OPEN'
    });
    const dismissRes = await fetch(`${baseUrl}/admin/reports/${report2._id}/dismiss`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ note: 'Not actionable' })
    });
    const dismissData = await dismissRes.json();
    assert(dismissRes.status === 200 && dismissData.data.status === 'DISMISSED', 'Admin can dismiss report');

    console.log('\n[TEST GROUP 8: Audit Logs & Broadcast In-App Notifications]');
    // 8.1 Query Audit Logs
    const auditRes = await fetch(`${baseUrl}/admin/audit-logs`, {
      headers: { Cookie: admin.cookie }
    });
    const auditData = await auditRes.json();
    assert(auditRes.status === 200 && auditData.data.logs.length >= 5, 'Admin can view immutable audit logs containing recorded actions');

    // 8.2 Broadcast Notification to all drivers
    const broadcastRes = await fetch(`${baseUrl}/admin/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Platform Maintenance Notice',
        message: 'Platform scheduled maintenance tonight from 2 AM to 3 AM UTC.',
        scope: 'role',
        targetRole: 'driver',
        priority: 'HIGH'
      })
    });
    const broadcastData = await broadcastRes.json();
    assert(broadcastRes.status === 200 && broadcastData.data.recipientsCount >= 1, 'Admin can broadcast notification to role');

    const driverBroadcastNotif = await Notification.findOne({ recipient: driver.id, type: 'SYSTEM' });
    assert(driverBroadcastNotif !== null && driverBroadcastNotif.title === 'Platform Maintenance Notice', 'Driver received broadcast notification');

    const broadcastLog = await AdminLog.findOne({ action: 'NOTIFICATION_BROADCAST' });
    assert(broadcastLog !== null, 'AdminLog created for NOTIFICATION_BROADCAST');

    console.log(`\n========================================`);
    console.log(`MODULE 11 TESTS COMPLETE: ${passed}/${total} PASSED`);
    console.log(`========================================\n`);

    if (passed === total) {
      console.log('ALL MODULE 11 TESTS PASSED!');
    } else {
      console.error(`FAILED: ${total - passed} tests failed.`);
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Unhandled error during test run:', err);
    process.exitCode = 1;
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  }
};

runTests();
