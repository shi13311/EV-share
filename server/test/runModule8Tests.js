import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import http from 'http';
import crypto from 'crypto';
import app from '../src/app.js';
import {
  User,
  Vehicle,
  Charger,
  ChargerSchedule,
  Booking,
  Payment,
  WebhookEvent
} from '../src/models/index.js';
import {
  calculateBookingPrice,
  calculateFinalAmount,
  toMinorUnits,
  fromMinorUnits
} from '../src/services/pricing.service.js';
import { getPaymentProvider } from '../src/services/providers/index.js';
import { acquirePaymentLock, buildPaymentLockKey, releaseLock } from '../src/services/lock.service.js';
import { seedAdminUser } from '../src/scripts/seedAdmin.js';
import { config } from '../src/config/env.js';

let mongoServer;
let server;
let baseUrl;

const runTests = async () => {
  console.log('--- STARTING MODULE 8 TEST SUITE: PRICING & PAYMENT SYSTEM ---');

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
    // SEED USERS, CHARGERS, VEHICLES, BOOKINGS
    // ----------------------------------------------------
    // 1. Host 1
    const hostRes = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Helen',
        email: 'helen@host.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543301',
        role: 'host',
        chargerLocation: '100 Green Avenue, Bandra, Mumbai',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const hostToken = hostRes.data.data.token;
    const hostId = hostRes.data.data.user._id;

    // 2. Driver 1
    const driver1Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Dan',
        email: 'dan@driver.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543302',
        role: 'driver',
        vehicleName: 'Hyundai Ioniq 5',
        connectorType: 'CCS2'
      })
    });
    const driver1Token = driver1Res.data.data.token;
    const driver1Id = driver1Res.data.data.user._id;

    // 3. Driver 2
    const driver2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Donna',
        email: 'donna@driver.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543303',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driver2Token = driver2Res.data.data.token;
    const driver2Id = driver2Res.data.data.user._id;

    // 4. Admin
    await seedAdminUser();
    const adminRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: config.admin.email,
        password: config.admin.password
      })
    });
    const adminToken = adminRes.data.data.token;
    const adminId = adminRes.data.data.user._id;

    // 5. Driver 1 Vehicle
    const v1Res = await request('/vehicles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${driver1Token}` },
      body: JSON.stringify({
        make: 'Hyundai',
        model: 'Ioniq 5',
        year: 2024,
        licensePlate: 'MH01AB1111',
        registrationNumber: 'MH01AB1111',
        connectorType: 'CCS2',
        chargingSpeed: 'DC_FAST',
        batteryCapacity: 72.6
      })
    });
    const vehicle1Id = v1Res.data.data.vehicle._id;

    // 6. Charger Listing
    const chargerRes = await request('/host/chargers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({
        title: 'Supercharge Green Hub',
        description: 'Ultra fast 50kW charging hub',
        address: '100 Green Avenue, Bandra',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400050',
        latitude: 19.0596,
        longitude: 72.8295,
        chargerType: 'DC_FAST',
        connectorType: 'CCS2',
        powerOutput: 50,
        pricing: {
          type: 'PER_HOUR',
          amount: 250,
          currency: 'INR'
        }
      })
    });
    const chargerId = chargerRes.data.data.charger._id;

    // Approve charger & set schedule
    await Charger.findByIdAndUpdate(chargerId, {
      verificationStatus: 'APPROVED',
      status: 'ACTIVE'
    });

    await ChargerSchedule.create({
      charger: chargerId,
      timezone: 'Asia/Kolkata',
      weeklySchedule: {
        monday: { enabled: true, windows: [{ startTime: '06:00', endTime: '22:00' }] },
        tuesday: { enabled: true, windows: [{ startTime: '06:00', endTime: '22:00' }] },
        wednesday: { enabled: true, windows: [{ startTime: '06:00', endTime: '22:00' }] },
        thursday: { enabled: true, windows: [{ startTime: '06:00', endTime: '22:00' }] },
        friday: { enabled: true, windows: [{ startTime: '06:00', endTime: '22:00' }] },
        saturday: { enabled: true, windows: [{ startTime: '06:00', endTime: '22:00' }] },
        sunday: { enabled: true, windows: [{ startTime: '06:00', endTime: '22:00' }] }
      }
    });

    // 7. Create a baseline booking for Driver 1 (future date)
    const testDate = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const createBookingRes = await request('/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${driver1Token}` },
      body: JSON.stringify({
        chargerId,
        vehicleId: vehicle1Id,
        date: testDate,
        startTime: '10:00',
        endTime: '12:00'
      })
    });

    if (createBookingRes.status !== 201) {
      throw new Error(`Failed to seed booking: ${JSON.stringify(createBookingRes.data)}`);
    }
    const booking1 = createBookingRes.data.data.booking;
    const booking1Id = booking1._id;

    // ====================================================
    // TESTS
    // ====================================================

    // TEST 1: Pricing Calculation (PER_HOUR, FIXED, PER_KWH)
    await test('Pricing Service calculates correct subtotal across pricing models', async () => {
      // 1. PER_HOUR (2 hours @ 200/hr = 400)
      const perHourResult = calculateBookingPrice({ type: 'PER_HOUR', amount: 200, currency: 'INR' }, 120);
      if (perHourResult.subtotal !== 400) {
        throw new Error(`Expected subtotal 400 for PER_HOUR, got ${perHourResult.subtotal}`);
      }

      // 2. FIXED (fixed 150)
      const fixedResult = calculateBookingPrice({ type: 'FIXED', amount: 150, currency: 'INR' }, 90);
      if (fixedResult.subtotal !== 150) {
        throw new Error(`Expected subtotal 150 for FIXED, got ${fixedResult.subtotal}`);
      }

      // 3. PER_KWH (7.4kW * 1hr = 7.4kWh @ 15/kWh = 111)
      const perKwhResult = calculateBookingPrice(
        { type: 'PER_KWH', amount: 15, currency: 'INR' },
        60,
        { powerOutput: 7.4 }
      );
      if (perKwhResult.subtotal !== 111) {
        throw new Error(`Expected subtotal 111 for PER_KWH, got ${perKwhResult.subtotal}`);
      }
    });

    // TEST 2: Final Amount Calculation with Platform Fee and Tax
    await test('Pricing Service accurately computes platform fees and taxes server-side', async () => {
      // 500 subtotal, 2% platform fee = 10, 18% tax on 510 = 91.80, total = 601.80
      const final = calculateFinalAmount(
        { subtotal: 500, currency: 'INR' },
        120,
        { platformFeePercent: 2, taxPercent: 18 }
      );

      if (final.subtotal !== 500) throw new Error(`Expected subtotal 500, got ${final.subtotal}`);
      if (final.platformFee !== 10) throw new Error(`Expected platformFee 10, got ${final.platformFee}`);
      if (final.tax !== 91.8) throw new Error(`Expected tax 91.8, got ${final.tax}`);
      if (final.total !== 601.8) throw new Error(`Expected total 601.8, got ${final.total}`);
      if (final.amountInMinorUnits !== 60180) {
        throw new Error(`Expected minor units 60180, got ${final.amountInMinorUnits}`);
      }
    });

    // TEST 3: Conversion to Minor Units and integer precision
    await test('Currency minor unit conversions eliminate floating-point drift', async () => {
      if (toMinorUnits(19.99) !== 1999) throw new Error('toMinorUnits failed for 19.99');
      if (toMinorUnits(0.1 + 0.2) !== 30) throw new Error('toMinorUnits failed for 0.1 + 0.2');
      if (fromMinorUnits(1999) !== 19.99) throw new Error('fromMinorUnits failed for 1999');
      if (fromMinorUnits(50000) !== 500) throw new Error('fromMinorUnits failed for 50000');
    });

    // TEST 4: Driver initiates payment order successfully
    let testOrderDetails = null;
    await test('POST /api/payments/create-order creates provider order for confirmed booking', async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: booking1Id })
      });

      if (res.status !== 201) {
        throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }

      const { data } = res.data;
      if (!data.orderId || !data.paymentId || !data.amount || !data.keyId) {
        throw new Error(`Incomplete order payload returned: ${JSON.stringify(data)}`);
      }

      // Verify payment was recorded in database with CREATED status
      const paymentDoc = await Payment.findById(data.paymentId);
      if (!paymentDoc || paymentDoc.status !== 'CREATED') {
        throw new Error('Payment document was not created with status CREATED');
      }

      // Verify booking paymentStatus was updated to PENDING
      const bookingDoc = await Booking.findById(booking1Id);
      if (bookingDoc.paymentStatus !== 'PENDING') {
        throw new Error(`Expected booking paymentStatus PENDING, got ${bookingDoc.paymentStatus}`);
      }

      testOrderDetails = data;
    });

    // TEST 5: Non-driver cannot create payment order
    await test('POST /api/payments/create-order returns 403 Forbidden for non-driver (Host)', async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${hostToken}` },
        body: JSON.stringify({ bookingId: booking1Id })
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403, got ${res.status}`);
      }
    });

    // TEST 6: Unauthenticated request cannot create payment order
    await test('POST /api/payments/create-order returns 401 Unauthorized without auth token', async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({ bookingId: booking1Id })
      });

      if (res.status !== 401) {
        throw new Error(`Expected 401, got ${res.status}`);
      }
    });

    // TEST 7: Non-existent booking returns 404
    await test('POST /api/payments/create-order returns 404 Not Found for non-existent booking', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: fakeId })
      });

      if (res.status !== 404) {
        throw new Error(`Expected 404, got ${res.status}`);
      }
    });

    // TEST 8: Driver cannot create order for another driver's booking
    await test("POST /api/payments/create-order returns 403 Forbidden for another driver's booking", async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver2Token}` },
        body: JSON.stringify({ bookingId: booking1Id })
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403, got ${res.status}`);
      }
    });

    // TEST 9: Order creation idempotency (subsequent call returns existing order)
    await test('POST /api/payments/create-order is idempotent and returns existing active order', async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: booking1Id })
      });

      if (res.status !== 201) {
        throw new Error(`Expected 201, got ${res.status}`);
      }

      if (res.data.data.orderId !== testOrderDetails.orderId) {
        throw new Error(`Expected reused orderId ${testOrderDetails.orderId}, got ${res.data.data.orderId}`);
      }
      if (res.data.data.paymentId.toString() !== testOrderDetails.paymentId.toString()) {
        throw new Error('Payment ID mismatch on idempotent call');
      }
    });

    // TEST 10: Server enforces calculated pricing (cannot inject custom client amount)
    await test('Security: Client cannot tamper with payment amount', async () => {
      // Create a second booking
      const b2Res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '13:00',
          endTime: '14:00'
        })
      });
      const b2Id = b2Res.data.data.booking._id;

      // Driver tries to pass amount: 1 and status: 'PAID'
      const tamperRes = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          bookingId: b2Id,
          amount: 1,
          status: 'PAID'
        })
      });

      // The validator or service must reject forbidden fields or calculate server-side
      // Our validator rejects forbidden field 'status' with 400
      if (tamperRes.status !== 400 && tamperRes.data?.data?.amount === 1) {
        throw new Error('Client-supplied amount or status was maliciously accepted!');
      }
    });

    // TEST 11: Valid payment verification with HMAC-SHA256 signature
    let generatedSignature = null;
    const testPaymentId = 'pay_test_' + crypto.randomBytes(6).toString('hex');
    await test('POST /api/payments/verify confirms payment with valid HMAC signature', async () => {
      // Calculate HMAC signature matching test provider secret ('test_secret_key')
      const payload = `${testOrderDetails.orderId}|${testPaymentId}`;
      generatedSignature = crypto.createHmac('sha256', 'test_secret_key').update(payload).digest('hex');

      const res = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          paymentId: testOrderDetails.paymentId,
          providerOrderId: testOrderDetails.orderId,
          providerPaymentId: testPaymentId,
          providerSignature: generatedSignature
        })
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      }

      // Check DB payment status
      const paymentDoc = await Payment.findById(testOrderDetails.paymentId);
      if (paymentDoc.status !== 'PAID') {
        throw new Error(`Expected payment status PAID, got ${paymentDoc.status}`);
      }
      if (!paymentDoc.paidAt) {
        throw new Error('Expected paidAt timestamp to be populated');
      }

      // Check DB booking paymentStatus
      const bookingDoc = await Booking.findById(booking1Id);
      if (bookingDoc.paymentStatus !== 'PAID') {
        throw new Error(`Expected booking paymentStatus PAID, got ${bookingDoc.paymentStatus}`);
      }
      if (bookingDoc.status !== 'CONFIRMED') {
        throw new Error(`Booking reservation status should remain CONFIRMED, got ${bookingDoc.status}`);
      }
    });

    // TEST 12: Cannot create payment order if booking is already paid
    await test('POST /api/payments/create-order returns 400 if booking is already paid', async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: booking1Id })
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request for already paid booking, got ${res.status}`);
      }
    });

    // TEST 13: Payment verification idempotency (re-verifying already paid transaction)
    await test('POST /api/payments/verify succeeds idempotently for already paid payment', async () => {
      const res = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          paymentId: testOrderDetails.paymentId,
          providerOrderId: testOrderDetails.orderId,
          providerPaymentId: testPaymentId,
          providerSignature: generatedSignature
        })
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
      if (res.data.data.payment.status !== 'PAID') {
        throw new Error('Payment status altered on idempotent re-verification');
      }
    });

    // TEST 14: Payment verification fails with invalid signature
    await test('POST /api/payments/verify rejects invalid signature with 400 and marks FAILED', async () => {
      // Create new booking for Driver 1
      const b3Res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '15:00',
          endTime: '16:00'
        })
      });
      const b3Id = b3Res.data.data.booking._id;

      const orderRes = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: b3Id })
      });
      const orderData = orderRes.data.data;

      // Send bogus signature
      const res = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          paymentId: orderData.paymentId,
          providerOrderId: orderData.orderId,
          providerPaymentId: 'pay_bogus_123',
          providerSignature: 'invalid_forged_signature_hash'
        })
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400, got ${res.status}`);
      }

      const paymentDoc = await Payment.findById(orderData.paymentId);
      if (paymentDoc.status !== 'FAILED') {
        throw new Error(`Expected payment status FAILED, got ${paymentDoc.status}`);
      }
    });

    // TEST 15: Concurrency / Payment Lock prevents duplicate race conditions
    await test('Payment Lock prevents concurrent verification collisions', async () => {
      const lockKey = buildPaymentLockKey('concurrent_test_id');
      const token1 = await acquirePaymentLock('concurrent_test_id', 10);
      if (!token1) throw new Error('Failed to acquire initial lock');

      let duplicateBlocked = false;
      try {
        await acquirePaymentLock('concurrent_test_id', 10);
      } catch (err) {
        duplicateBlocked = err.statusCode === 409;
      }

      await releaseLock(lockKey, token1);
      if (!duplicateBlocked) {
        throw new Error('Concurrent lock acquisition was not blocked with 409 Conflict');
      }
    });

    // TEST 16: Webhook processes payment.captured event with raw body HMAC
    const webhookPaymentId = 'pay_hook_' + crypto.randomBytes(6).toString('hex');
    const webhookOrderId = 'order_hook_' + crypto.randomBytes(6).toString('hex');
    let webhookEventId = 'evt_' + crypto.randomBytes(6).toString('hex');

    await test('POST /api/payments/webhook processes payment.captured and updates state', async () => {
      // Create a booking and payment in CREATED state
      const b4Res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '17:00',
          endTime: '18:00'
        })
      });
      const b4Id = b4Res.data.data.booking._id;

      const paymentDoc = new Payment({
        booking: b4Id,
        driver: driver1Id,
        host: hostId,
        provider: 'RAZORPAY',
        providerOrderId: webhookOrderId,
        amount: 250,
        currency: 'INR',
        status: 'CREATED'
      });
      await paymentDoc.save();

      const webhookPayload = {
        event: 'payment.captured',
        id: webhookEventId,
        payload: {
          payment: {
            entity: {
              id: webhookPaymentId,
              order_id: webhookOrderId,
              amount: 25000,
              currency: 'INR',
              status: 'captured',
              method: 'upi'
            }
          }
        }
      };

      const rawBody = JSON.stringify(webhookPayload);
      const signature = crypto.createHmac('sha256', 'test_webhook_secret').update(rawBody).digest('hex');

      const res = await request('/payments/webhook', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': signature,
          'x-razorpay-event-id': webhookEventId
        },
        body: rawBody
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      }

      // Check DB payment updated to PAID
      const updatedPayment = await Payment.findById(paymentDoc._id);
      if (updatedPayment.status !== 'PAID') {
        throw new Error(`Expected payment status PAID, got ${updatedPayment.status}`);
      }
      if (updatedPayment.method !== 'upi') {
        throw new Error(`Expected method upi, got ${updatedPayment.method}`);
      }

      // Check booking updated to PAID
      const updatedBooking = await Booking.findById(b4Id);
      if (updatedBooking.paymentStatus !== 'PAID') {
        throw new Error(`Expected booking paymentStatus PAID, got ${updatedBooking.paymentStatus}`);
      }
    });

    // TEST 17: Webhook rejects invalid signature
    await test('POST /api/payments/webhook rejects forged signature with 400 Bad Request', async () => {
      const rawBody = JSON.stringify({ event: 'payment.captured', id: 'evt_fake_999' });
      const res = await request('/payments/webhook', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': 'invalid_forged_webhook_signature',
          'x-razorpay-event-id': 'evt_fake_999'
        },
        body: rawBody
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      }
    });

    // TEST 18: Webhook event deduplication / replay attack protection
    await test('POST /api/payments/webhook deduplicates events with identical eventId', async () => {
      const webhookPayload = {
        event: 'payment.captured',
        id: webhookEventId,
        payload: {
          payment: {
            entity: {
              id: webhookPaymentId,
              order_id: webhookOrderId,
              amount: 25000,
              currency: 'INR',
              status: 'captured'
            }
          }
        }
      };

      const rawBody = JSON.stringify(webhookPayload);
      const signature = crypto.createHmac('sha256', 'test_webhook_secret').update(rawBody).digest('hex');

      const res = await request('/payments/webhook', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': signature,
          'x-razorpay-event-id': webhookEventId
        },
        body: rawBody
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
      if (res.data.status !== 'already_processed') {
        throw new Error(`Expected already_processed status, got ${res.data.status}`);
      }
    });

    // TEST 19: Webhook payment.failed marks payment and booking as FAILED
    await test('POST /api/payments/webhook updates payment to FAILED on payment.failed event', async () => {
      const failOrderId = 'order_fail_' + crypto.randomBytes(6).toString('hex');
      const failEventId = 'evt_fail_' + crypto.randomBytes(6).toString('hex');

      const b5Res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '19:00',
          endTime: '20:00'
        })
      });
      const b5Id = b5Res.data.data.booking._id;

      const failPayment = new Payment({
        booking: b5Id,
        driver: driver1Id,
        host: hostId,
        provider: 'RAZORPAY',
        providerOrderId: failOrderId,
        amount: 250,
        currency: 'INR',
        status: 'CREATED'
      });
      await failPayment.save();

      const webhookPayload = {
        event: 'payment.failed',
        id: failEventId,
        payload: {
          payment: {
            entity: {
              id: 'pay_failed_123',
              order_id: failOrderId,
              error_description: 'Card expired or declined by issuing bank'
            }
          }
        }
      };

      const rawBody = JSON.stringify(webhookPayload);
      const signature = crypto.createHmac('sha256', 'test_webhook_secret').update(rawBody).digest('hex');

      const res = await request('/payments/webhook', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': signature,
          'x-razorpay-event-id': failEventId
        },
        body: rawBody
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }

      const updatedPayment = await Payment.findById(failPayment._id);
      if (updatedPayment.status !== 'FAILED') {
        throw new Error(`Expected payment status FAILED, got ${updatedPayment.status}`);
      }
      if (!updatedPayment.failureReason.includes('Card expired')) {
        throw new Error(`Expected failureReason to be captured, got ${updatedPayment.failureReason}`);
      }
    });

    // TEST 20: Driver payment history retrieval
    await test('GET /api/payments/my retrieves paginated payment records for driver', async () => {
      const res = await request('/payments/my?page=1&limit=5', {
        headers: { Authorization: `Bearer ${driver1Token}` }
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }

      const { payments, pagination } = res.data.data;
      if (!Array.isArray(payments) || payments.length === 0) {
        throw new Error('Expected non-empty array of payments for driver');
      }
      if (!pagination || pagination.total < 1) {
        throw new Error('Pagination metadata missing or invalid');
      }
    });

    // TEST 21: Payment details access and RBAC
    await test('GET /api/payments/:id enforces RBAC access permissions', async () => {
      // Driver 1 owns testOrderDetails.paymentId -> should succeed
      const driverRes = await request(`/payments/${testOrderDetails.paymentId}`, {
        headers: { Authorization: `Bearer ${driver1Token}` }
      });
      if (driverRes.status !== 200) {
        throw new Error(`Owner driver denied: ${driverRes.status}`);
      }

      // Host owns charger in testOrderDetails.paymentId -> should succeed
      const hostCheckRes = await request(`/payments/${testOrderDetails.paymentId}`, {
        headers: { Authorization: `Bearer ${hostToken}` }
      });
      if (hostCheckRes.status !== 200) {
        throw new Error(`Charger host denied: ${hostCheckRes.status}`);
      }

      // Admin -> should succeed
      const adminCheckRes = await request(`/payments/${testOrderDetails.paymentId}`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      if (adminCheckRes.status !== 200) {
        throw new Error(`Admin denied: ${adminCheckRes.status}`);
      }

      // Driver 2 does NOT own this payment -> should be 403 Forbidden
      const unauthorizedRes = await request(`/payments/${testOrderDetails.paymentId}`, {
        headers: { Authorization: `Bearer ${driver2Token}` }
      });
      if (unauthorizedRes.status !== 403) {
        throw new Error(`Expected 403 Forbidden for third party, got ${unauthorizedRes.status}`);
      }
    });

    // TEST 22: Refund workflow updates payment and booking status
    await test('POST /api/payments/:id/refund processes refund and updates payment & booking', async () => {
      // Host Helen refunds booking 1 payment
      const refundRes = await request(`/payments/${testOrderDetails.paymentId}/refund`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${hostToken}` },
        body: JSON.stringify({
          amount: testOrderDetails.amount,
          reason: 'Host emergency charger maintenance'
        })
      });

      if (refundRes.status !== 200) {
        throw new Error(`Expected 200, got ${refundRes.status}: ${JSON.stringify(refundRes.data)}`);
      }

      const updatedPayment = await Payment.findById(testOrderDetails.paymentId);
      if (updatedPayment.status !== 'REFUNDED') {
        throw new Error(`Expected payment status REFUNDED, got ${updatedPayment.status}`);
      }
      if (updatedPayment.refunds.length === 0) {
        throw new Error('Refund record was not appended to payment');
      }

      const updatedBooking = await Booking.findById(booking1Id);
      if (updatedBooking.paymentStatus !== 'REFUNDED') {
        throw new Error(`Expected booking paymentStatus REFUNDED, got ${updatedBooking.paymentStatus}`);
      }
    });

    // TEST 23: Driver cannot initiate refunds (Forbidden)
    await test('POST /api/payments/:id/refund returns 403 Forbidden for driver', async () => {
      const res = await request(`/payments/${testOrderDetails.paymentId}/refund`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ reason: 'Driver requested refund' })
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403, got ${res.status}`);
      }
    });

    // TEST 24: Payment reconciliation endpoint
    await test('POST /api/payments/:id/reconcile allows admin to verify gateway status', async () => {
      const res = await request(`/payments/${testOrderDetails.paymentId}/reconcile`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` }
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
    });

  } finally {
    console.log(`\n========================================`);
    console.log(`MODULE 8 TESTS: ${passed}/${total} PASSED`);
    console.log(`========================================\n`);

    if (server) await new Promise((res) => server.close(res));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  }
};

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Test suite failed unexpectedly:', err);
    process.exit(1);
  });
