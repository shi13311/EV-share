import crypto from 'crypto';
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
  Notification,
  NOTIFICATION_TYPES
} from '../src/models/index.js';
import {
  createNotification,
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  notifyUser,
  notifyUsers,
  notifyRole,
  notifyAccountSuspended,
  notifyAccountReactivated
} from '../src/services/notification.service.js';
import {
  notifyChargerApproved,
  notifyChargerRejected,
  updateHostChargerStatus
} from '../src/services/charger.service.js';
import { createBooking, cancelBooking } from '../src/services/booking.service.js';
import { verifyPayment, handleWebhook, processRefund } from '../src/services/payment.service.js';
import { createReview, addHostReply } from '../src/services/review.service.js';
import { getPaymentProvider } from '../src/services/providers/index.js';
import { config } from '../src/config/env.js';

let mongoServer;
let server;
let baseUrl;

const runTests = async () => {
  console.log('--- STARTING MODULE 10 TEST SUITE: NOTIFICATIONS SYSTEM ---');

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

  const test = async (name, fn) => {
    total++;
    try {
      await fn();
      console.log(`  ✓ [TEST ${total}] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ [TEST ${total}] ${name}`);
      console.error(`    Error: ${err.message}`);
    }
  };

  const request = async (path, options = {}) => {
    const url = `${baseUrl}${path}`;
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const res = await fetch(url, { ...options, headers });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data };
  };

  try {
    // ----------------------------------------------------
    // SEED TEST USERS
    // ----------------------------------------------------
    const driverRes = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Alex',
        email: 'alex.driver@example.com',
        mobile: '+919876543201',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driverToken = driverRes.headers.get('set-cookie')?.split(';')[0];
    const driverAuth = { Cookie: driverToken };
    const driverUser = await User.findOne({ email: 'alex.driver@example.com' });

    const driver2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Bob',
        email: 'bob.driver@example.com',
        mobile: '+919876543202',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        role: 'driver',
        vehicleName: 'MG ZS EV',
        connectorType: 'CCS2'
      })
    });
    const driver2Token = driver2Res.headers.get('set-cookie')?.split(';')[0];
    const driver2Auth = { Cookie: driver2Token };
    const driver2User = await User.findOne({ email: 'bob.driver@example.com' });

    const hostRes = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Priya',
        email: 'priya.host@example.com',
        mobile: '+919876543203',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        role: 'host',
        chargerLocation: 'A-42 South Extension Part 1, New Delhi',
        availableConnectors: ['CCS2', 'TYPE_2']
      })
    });
    const hostToken = hostRes.headers.get('set-cookie')?.split(';')[0];
    const hostAuth = { Cookie: hostToken };
    const hostUser = await User.findOne({ email: 'priya.host@example.com' });

    // Seed Driver Vehicle
    const vehicle = await Vehicle.create({
      user: driverUser._id,
      make: 'Tata',
      model: 'Nexon EV',
      year: 2023,
      registrationNumber: 'DL01EV1001',
      batteryCapacity: 40.5,
      connectorType: 'CCS2',
      chargingType: 'BOTH'
    });

    // Seed Host Charger
    const charger = await Charger.create({
      host: hostUser._id,
      title: 'South Ex Fast Charging Hub',
      description: 'Superfast 50kW CCS2 charger with dedicated spot',
      address: 'A-42 South Extension Part 1',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110049',
      country: 'India',
      location: { type: 'Point', coordinates: [77.2197, 28.5703] },
      chargerType: 'DC_FAST',
      connectorType: 'CCS2',
      powerOutput: 50,
      pricing: { pricingType: 'PER_UNIT', amount: 18, currency: 'INR' },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    });

    // Seed Operating Schedule
    await ChargerSchedule.create({
      charger: charger._id,
      host: hostUser._id,
      timezone: 'Asia/Kolkata',
      slotDurationMinutes: 60,
      bufferMinutes: 0,
      maxAdvanceBookingDays: 180,
      weeklySchedule: [
        { dayOfWeek: 'MONDAY', enabled: true, timeWindows: [{ startTime: '00:00', endTime: '23:59' }] },
        { dayOfWeek: 'TUESDAY', enabled: true, timeWindows: [{ startTime: '00:00', endTime: '23:59' }] },
        { dayOfWeek: 'WEDNESDAY', enabled: true, timeWindows: [{ startTime: '00:00', endTime: '23:59' }] },
        { dayOfWeek: 'THURSDAY', enabled: true, timeWindows: [{ startTime: '00:00', endTime: '23:59' }] },
        { dayOfWeek: 'FRIDAY', enabled: true, timeWindows: [{ startTime: '00:00', endTime: '23:59' }] },
        { dayOfWeek: 'SATURDAY', enabled: true, timeWindows: [{ startTime: '00:00', endTime: '23:59' }] },
        { dayOfWeek: 'SUNDAY', enabled: true, timeWindows: [{ startTime: '00:00', endTime: '23:59' }] }
      ]
    });

    // ----------------------------------------------------
    // TEST 1: Model validation - Create valid notification
    // ----------------------------------------------------
    await test('Model validation - Create valid notification with correct defaults', async () => {
      const notif = await createNotification({
        recipientId: driverUser._id,
        type: 'SYSTEM',
        title: 'Welcome to EV-Share',
        message: 'Your account is active. Explore nearby chargers anytime.'
      });

      if (!notif._id) throw new Error('Notification not created');
      if (notif.priority !== 'MEDIUM') throw new Error(`Expected default priority MEDIUM, got ${notif.priority}`);
      if (notif.readAt !== null) throw new Error('Expected readAt to be null');
      if (notif.isRead !== false) throw new Error('Expected isRead to be false');
    });

    // ----------------------------------------------------
    // TEST 2: Model validation - Rejects invalid notification type
    // ----------------------------------------------------
    await test('Model validation - Rejects invalid notification type', async () => {
      let threw = false;
      try {
        await createNotification({
          recipientId: driverUser._id,
          type: 'INVALID_TYPE_XYZ',
          title: 'Test Title',
          message: 'Test message'
        });
      } catch (err) {
        threw = true;
        if (!err.message.includes('Invalid notification type')) {
          throw new Error(`Unexpected error message: ${err.message}`);
        }
      }
      if (!threw) throw new Error('Expected invalid type to throw error');
    });

    // ----------------------------------------------------
    // TEST 3: Model validation - Rejects non-existent recipient
    // ----------------------------------------------------
    await test('Model validation - Rejects non-existent recipient', async () => {
      let threw = false;
      try {
        await createNotification({
          recipientId: new mongoose.Types.ObjectId(),
          type: 'SYSTEM',
          title: 'Test Title',
          message: 'Test message'
        });
      } catch (err) {
        threw = true;
        if (!err.message.includes('recipient user does not exist')) {
          throw new Error(`Unexpected error message: ${err.message}`);
        }
      }
      if (!threw) throw new Error('Expected non-existent recipient to throw error');
    });

    // ----------------------------------------------------
    // TEST 4: Security - Strip sensitive payment & auth credentials from notification data
    // ----------------------------------------------------
    await test('Security - Strips sensitive payment/auth credentials from metadata', async () => {
      const notif = await createNotification({
        recipientId: driverUser._id,
        type: 'SYSTEM',
        title: 'Security Sanitization Check',
        message: 'Checking metadata payload sanitization',
        data: {
          bookingId: 'book_123',
          cardNumber: '4111222233334444',
          cvv: '123',
          token: 'jwt_super_secret',
          password: 'mySecretPassword',
          upiPin: '9876'
        }
      });

      if (notif.data.bookingId !== 'book_123') throw new Error('Legitimate data field lost');
      if (notif.data.cardNumber || notif.data.cvv || notif.data.token || notif.data.password || notif.data.upiPin) {
        throw new Error('Sensitive credentials leaked into notification data!');
      }
    });

    // ----------------------------------------------------
    // TEST 5: API - Unauthenticated access rejected with 401
    // ----------------------------------------------------
    await test('API - Unauthenticated access rejected with HTTP 401 Unauthorized', async () => {
      const res = await request('/notifications');
      if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);

      const unreadRes = await request('/notifications/unread-count');
      if (unreadRes.status !== 401) throw new Error(`Expected 401, got ${unreadRes.status}`);

      const readRes = await request('/notifications/someId/read', { method: 'PATCH' });
      if (readRes.status !== 401) throw new Error(`Expected 401, got ${readRes.status}`);
    });

    // ----------------------------------------------------
    // TEST 6: API - GET /api/notifications returns user's notifications with pagination
    // ----------------------------------------------------
    await test('API - GET /api/notifications returns paginated list for authenticated user', async () => {
      const res = await request('/notifications?page=1&limit=10', { headers: driverAuth });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!res.data.success) throw new Error('Expected success: true');
      if (!Array.isArray(res.data.data.notifications)) throw new Error('Expected notifications array');
      if (res.data.data.notifications.length < 2) throw new Error('Expected at least 2 notifications');
      if (typeof res.data.data.unreadCount !== 'number') throw new Error('Expected unreadCount in response');
    });

    // ----------------------------------------------------
    // TEST 7: API - Query validation rejects invalid pagination (limit > 50 or page < 1)
    // ----------------------------------------------------
    await test('API - Pagination validation rejects invalid page and excess limit', async () => {
      const res1 = await request('/notifications?limit=100', { headers: driverAuth });
      if (res1.status !== 400) throw new Error(`Expected 400 for limit=100, got ${res1.status}`);

      const res2 = await request('/notifications?page=0', { headers: driverAuth });
      if (res2.status !== 400) throw new Error(`Expected 400 for page=0, got ${res2.status}`);
    });

    // ----------------------------------------------------
    // TEST 8: API - GET /api/notifications/unread-count
    // ----------------------------------------------------
    await test('API - GET /api/notifications/unread-count returns accurate unread count', async () => {
      const res = await request('/notifications/unread-count', { headers: driverAuth });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (typeof res.data.data.unreadCount !== 'number') throw new Error('Expected unreadCount number');
      if (res.data.data.unreadCount < 2) throw new Error('Expected unread count >= 2');
    });

    // ----------------------------------------------------
    // TEST 9: API - PATCH /api/notifications/:id/read marks single notification read
    // ----------------------------------------------------
    let notifToRead;
    await test('API - PATCH /api/notifications/:id/read marks notification as read and is idempotent', async () => {
      const listRes = await request('/notifications?limit=5', { headers: driverAuth });
      notifToRead = listRes.data.data.notifications[0];

      const readRes = await request(`/notifications/${notifToRead._id}/read`, {
        method: 'PATCH',
        headers: driverAuth
      });

      if (readRes.status !== 200) throw new Error(`Expected 200, got ${readRes.status}`);
      if (!readRes.data.data.notification.readAt) throw new Error('Expected readAt to be set');

      // Check unread count decreased
      const countRes = await request('/notifications/unread-count', { headers: driverAuth });
      if (countRes.data.data.unreadCount !== listRes.data.data.unreadCount - 1) {
        throw new Error('Unread count did not decrement correctly');
      }

      // Idempotency: call again, readAt remains the same
      const readAgainRes = await request(`/notifications/${notifToRead._id}/read`, {
        method: 'PATCH',
        headers: driverAuth
      });
      if (readAgainRes.status !== 200) throw new Error('Expected 200 on repeated mark read');
    });

    // ----------------------------------------------------
    // TEST 10: Security - Cross-user IDOR access prevention
    // ----------------------------------------------------
    await test('Security - User B cannot view or mark read User A notification (IDOR blocked)', async () => {
      // Driver 2 attempts to mark Driver 1's notification as read
      const res = await request(`/notifications/${notifToRead._id}/read`, {
        method: 'PATCH',
        headers: driver2Auth
      });

      // Should return 404 (does not leak notification existence to another user)
      if (res.status !== 404) throw new Error(`Expected 404 for unauthorized notification read, got ${res.status}`);

      // Driver 2 requests own notifications, should NOT see Driver 1's notification
      const d2List = await request('/notifications', { headers: driver2Auth });
      if (d2List.data.data.notifications.some((n) => n._id === notifToRead._id)) {
        throw new Error("Driver 2 saw Driver 1's notification!");
      }
    });

    // ----------------------------------------------------
    // TEST 11: API - PATCH /api/notifications/read-all marks all notifications read
    // ----------------------------------------------------
    await test('API - PATCH /api/notifications/read-all marks all unread notifications read', async () => {
      const res = await request('/notifications/read-all', {
        method: 'PATCH',
        headers: driverAuth
      });

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (typeof res.data.data.updatedCount !== 'number') throw new Error('Expected updatedCount');

      // Unread count should now be 0
      const countRes = await request('/notifications/unread-count', { headers: driverAuth });
      if (countRes.data.data.unreadCount !== 0) {
        throw new Error(`Expected unreadCount to be 0, got ${countRes.data.data.unreadCount}`);
      }
    });

    // ----------------------------------------------------
    // TEST 12: Booking Confirmed & Booking Created Notifications
    // ----------------------------------------------------
    const baseNow = new Date();
    const toFutureDateStr = (daysAhead) => {
      const d = new Date(baseNow.getTime() + daysAhead * 86400000);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    const bookingDate1 = toFutureDateStr(10);
    const bookingDate2 = toFutureDateStr(11);
    const bookingDate3 = toFutureDateStr(12);
    const bookingDate4 = toFutureDateStr(13);

    let createdBooking;
    await test('Booking workflow - Creates BOOKING_CONFIRMED for driver and BOOKING_CREATED for host', async () => {
      const bookingDate = bookingDate1;
      createdBooking = await createBooking({
        driverId: driverUser._id,
        chargerId: charger._id,
        vehicleId: vehicle._id,
        date: bookingDate,
        startTime: '10:00',
        endTime: '11:00'
      });

      // Check Driver received BOOKING_CONFIRMED
      const driverNotif = await Notification.findOne({
        recipient: driverUser._id,
        type: 'BOOKING_CONFIRMED'
      });
      if (!driverNotif) throw new Error('Driver did not receive BOOKING_CONFIRMED notification');
      if (!driverNotif.title.includes('Booking Confirmed')) throw new Error('Unexpected driver notification title');

      // Check Host received BOOKING_CREATED
      const hostNotif = await Notification.findOne({
        recipient: hostUser._id,
        type: 'BOOKING_CREATED'
      });
      if (!hostNotif) throw new Error('Host did not receive BOOKING_CREATED notification');
      if (!hostNotif.title.includes('New Booking Received')) throw new Error('Unexpected host notification title');
    });

    // ----------------------------------------------------
    // TEST 13: Booking Cancelled Notification
    // ----------------------------------------------------
    await test('Booking workflow - Driver cancellation dispatches BOOKING_CANCELLED to host', async () => {
      await cancelBooking(createdBooking._id, driverUser._id, 'driver', 'Change of travel plans');

      const hostNotif = await Notification.findOne({
        recipient: hostUser._id,
        type: 'BOOKING_CANCELLED'
      });
      if (!hostNotif) throw new Error('Host did not receive BOOKING_CANCELLED notification');
      if (!hostNotif.title.includes('Booking Cancelled')) throw new Error('Unexpected host cancellation notification title');
    });

    // ----------------------------------------------------
    // TEST 14: Payment Verified & Webhook Notifications (PAID & FAILED)
    // ----------------------------------------------------
    await test('Payment workflow - Verification dispatches PAYMENT_SUCCESS to driver', async () => {
      // Create new booking for payment
      const pBooking = await createBooking({
        driverId: driverUser._id,
        chargerId: charger._id,
        vehicleId: vehicle._id,
        date: bookingDate2,
        startTime: '14:00',
        endTime: '15:00'
      });

      const payment = await Payment.create({
        booking: pBooking._id,
        driver: driverUser._id,
        host: hostUser._id,
        provider: 'RAZORPAY',
        providerOrderId: 'order_test_notif_1',
        amount: 300,
        currency: 'INR',
        status: 'CREATED'
      });

      // Calculate valid HMAC-SHA256 signature for test provider
      const provider = getPaymentProvider('RAZORPAY');
      const sigSecret = provider.keySecret || 'test_secret_key';
      const payload = `order_test_notif_1|pay_test_notif_1`;
      const validSig = crypto.createHmac('sha256', sigSecret).update(payload).digest('hex');

      // Verify payment with valid signature
      await verifyPayment({
        paymentId: payment._id,
        providerOrderId: 'order_test_notif_1',
        providerPaymentId: 'pay_test_notif_1',
        providerSignature: validSig,
        userId: driverUser._id
      });

      const pNotif = await Notification.findOne({
        recipient: driverUser._id,
        type: 'PAYMENT_SUCCESS'
      });
      if (!pNotif) throw new Error('Driver did not receive PAYMENT_SUCCESS notification');
      if (pNotif.priority !== 'HIGH') throw new Error('Payment success notification should have HIGH priority');
    });

    // ----------------------------------------------------
    // TEST 15: Payment Refund Notification
    // ----------------------------------------------------
    await test('Payment workflow - Refund dispatches PAYMENT_REFUNDED to driver', async () => {
      const pBooking = await createBooking({
        driverId: driverUser._id,
        chargerId: charger._id,
        vehicleId: vehicle._id,
        date: bookingDate3,
        startTime: '16:00',
        endTime: '17:00'
      });

      const payment = await Payment.create({
        booking: pBooking._id,
        driver: driverUser._id,
        host: hostUser._id,
        provider: 'RAZORPAY',
        providerOrderId: 'order_refund_1',
        providerPaymentId: 'pay_refund_1',
        amount: 250,
        currency: 'INR',
        status: 'PAID',
        paidAt: new Date()
      });

      await processRefund({
        paymentId: payment._id,
        userId: hostUser._id,
        userRole: 'host',
        reason: 'Charger maintenance required'
      });

      const refundNotif = await Notification.findOne({
        recipient: driverUser._id,
        type: 'PAYMENT_REFUNDED'
      });
      if (!refundNotif) throw new Error('Driver did not receive PAYMENT_REFUNDED notification');
      if (!refundNotif.title.includes('Refund Processed')) throw new Error('Unexpected refund title');
    });

    // ----------------------------------------------------
    // TEST 16: Charger Notifications (APPROVED, REJECTED, UNLISTED)
    // ----------------------------------------------------
    await test('Charger workflow - Dispatches CHARGER_APPROVED, CHARGER_REJECTED, and CHARGER_UNLISTED', async () => {
      // 1. Approval
      await notifyChargerApproved(charger._id);
      const appNotif = await Notification.findOne({
        recipient: hostUser._id,
        type: 'CHARGER_APPROVED'
      });
      if (!appNotif) throw new Error('Host did not receive CHARGER_APPROVED notification');

      // 2. Rejection
      await notifyChargerRejected(charger._id, 'Photos are unclear');
      const rejNotif = await Notification.findOne({
        recipient: hostUser._id,
        type: 'CHARGER_REJECTED'
      });
      if (!rejNotif) throw new Error('Host did not receive CHARGER_REJECTED notification');

      // 3. Unlisting
      await updateHostChargerStatus(charger._id, hostUser._id, 'UNLISTED');
      const unlistNotif = await Notification.findOne({
        recipient: hostUser._id,
        type: 'CHARGER_UNLISTED'
      });
      if (!unlistNotif) throw new Error('Host did not receive CHARGER_UNLISTED notification');
    });

    // ----------------------------------------------------
    // TEST 17: Review Received & Review Reply Notifications
    // ----------------------------------------------------
    await test('Review workflow - Dispatches REVIEW_RECEIVED to host and REVIEW_REPLY_RECEIVED to driver', async () => {
      // Re-activate charger after previous unlisting test
      await updateHostChargerStatus(charger._id, hostUser._id, 'ACTIVE');

      // Create valid completed booking in the past
      const pastBooking = await createBooking({
        driverId: driverUser._id,
        chargerId: charger._id,
        vehicleId: vehicle._id,
        date: bookingDate4,
        startTime: '10:00',
        endTime: '11:00'
      });

      pastBooking.status = 'COMPLETED';
      pastBooking.paymentStatus = 'PAID';
      pastBooking.startAt = new Date(Date.now() - 3600000 * 5);
      pastBooking.endAt = new Date(Date.now() - 3600000 * 4);
      await pastBooking.save();

      // Driver creates review
      const review = await createReview({
        bookingId: pastBooking._id,
        rating: 5,
        title: 'Awesome Charger',
        comment: 'Worked very fast, host was super courteous.',
        driverId: driverUser._id
      });

      const revNotif = await Notification.findOne({
        recipient: hostUser._id,
        type: 'REVIEW_RECEIVED'
      });
      if (!revNotif) throw new Error('Host did not receive REVIEW_RECEIVED notification');
      if (revNotif.data.rating !== 5) throw new Error('Expected rating: 5 in notification data');

      // Host replies to review
      await addHostReply({
        reviewId: review._id,
        reply: 'Thank you for visiting! Drive safe.',
        hostId: hostUser._id
      });

      const replyNotif = await Notification.findOne({
        recipient: driverUser._id,
        type: 'REVIEW_REPLY_RECEIVED'
      });
      if (!replyNotif) throw new Error('Driver did not receive REVIEW_REPLY_RECEIVED notification');
    });

    // ----------------------------------------------------
    // TEST 18: Account Suspension & Reactivation Notifications
    // ----------------------------------------------------
    await test('Account management - Dispatches ACCOUNT_SUSPENDED and ACCOUNT_REACTIVATED', async () => {
      await notifyAccountSuspended(driver2User._id, 'Unusual activity detected');
      const suspNotif = await Notification.findOne({
        recipient: driver2User._id,
        type: 'ACCOUNT_SUSPENDED'
      });
      if (!suspNotif) throw new Error('User did not receive ACCOUNT_SUSPENDED notification');

      await notifyAccountReactivated(driver2User._id);
      const reactNotif = await Notification.findOne({
        recipient: driver2User._id,
        type: 'ACCOUNT_REACTIVATED'
      });
      if (!reactNotif) throw new Error('User did not receive ACCOUNT_REACTIVATED notification');
    });

    // ----------------------------------------------------
    // TEST 19: Duplicate eventKey protection
    // ----------------------------------------------------
    await test('Duplicate protection - Same eventKey suppresses duplicate notifications', async () => {
      const eventKey = 'test:dedup:event:123';
      const notif1 = await createNotification({
        recipientId: driverUser._id,
        type: 'SYSTEM',
        title: 'Dedup Test',
        message: 'First attempt',
        eventKey
      });

      const notif2 = await createNotification({
        recipientId: driverUser._id,
        type: 'SYSTEM',
        title: 'Dedup Test',
        message: 'Second attempt should return same instance',
        eventKey
      });

      if (notif1._id.toString() !== notif2._id.toString()) {
        throw new Error('Duplicate notification created for identical eventKey!');
      }

      const totalCount = await Notification.countDocuments({
        recipient: driverUser._id,
        eventKey
      });
      if (totalCount !== 1) {
        throw new Error(`Expected exactly 1 notification with eventKey, found ${totalCount}`);
      }
    });

    // ----------------------------------------------------
    // TEST 20: Broadcast / Multicast helpers (notifyUsers and notifyRole)
    // ----------------------------------------------------
    await test('Admin helpers - notifyUsers and notifyRole dispatch notifications cleanly', async () => {
      // Broadcast to multiple users
      const usersNotified = await notifyUsers([driverUser._id, hostUser._id], {
        type: 'SYSTEM',
        title: 'Scheduled Platform Maintenance',
        message: 'EV-Share will undergo maintenance tonight at 2 AM IST.'
      });

      if (usersNotified.length !== 2) throw new Error(`Expected 2 notifications created, got ${usersNotified.length}`);

      // Broadcast to all drivers
      const driversNotified = await notifyRole('driver', {
        type: 'SYSTEM',
        title: 'Special Summer EV Discount',
        message: 'Enjoy 10% off at participating host chargers this week!'
      });

      if (driversNotified.length < 2) throw new Error('Expected all drivers to receive role notification');
    });

    // ----------------------------------------------------
    // TEST 21: Soft-delete notification
    // ----------------------------------------------------
    await test('API - DELETE /api/notifications/:id soft-deletes notification', async () => {
      const notif = await createNotification({
        recipientId: driverUser._id,
        type: 'SYSTEM',
        title: 'Temporary Notice',
        message: 'Will be deleted'
      });

      const delRes = await request(`/notifications/${notif._id}`, {
        method: 'DELETE',
        headers: driverAuth
      });

      if (delRes.status !== 200) throw new Error(`Expected 200 on delete, got ${delRes.status}`);

      // Verify excluded from user notification list
      const listRes = await request('/notifications', { headers: driverAuth });
      const found = listRes.data.data.notifications.find((n) => n._id === notif._id.toString());
      if (found) throw new Error('Deleted notification still appeared in notification list');

      // Record still exists in DB as soft-deleted
      const inDb = await Notification.findById(notif._id);
      if (!inDb || !inDb.isDeleted) throw new Error('Expected record to be marked isDeleted: true');
    });

  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongoServer) {
      await mongoServer.stop();
    }
  }

  console.log('====================================================');
  console.log(`MODULE 10 TEST SUITE FINISHED: ${passed} / ${total} TESTS PASSED`);
  console.log('====================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
};

runTests().catch((err) => {
  console.error('Fatal Module 10 test suite error:', err);
  process.exit(1);
});
