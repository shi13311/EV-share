import crypto from 'crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import { config } from '../src/config/env.js';
import { User, Vehicle, Charger, ChargerSchedule, Booking, Payment } from '../src/models/index.js';

let passed = 0;
let failed = 0;
let serverInstance = null;
let mongoServer = null;
let baseUrl = '';

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

async function request(path, options = {}) {
  const url = `${baseUrl}/api${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  return { status: response.status, data };
}

async function runPaymentFlowAudit() {
  console.log('\n========================================');
  console.log('   EV-SHARE PAYMENT FLOW AUDIT SUITE    ');
  console.log('========================================\n');

  try {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    serverInstance = app.listen(0);
    const port = serverInstance.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const runId = Date.now();

    // 1. Create Driver and Host Users
    const driverEmail = `paydriver_${runId}@evshare.test`;
    const hostEmail = `payhost_${runId}@evshare.test`;

    const hostReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Audit Host',
        email: hostEmail,
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543201',
        role: 'host',
        chargerLocation: 'Sector 62, Noida',
        availableConnectors: ['CCS2']
      })
    });
    const hostToken = hostReg.data?.data?.token;
    const hostId = hostReg.data?.data?.user?._id;

    const driverReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Audit Driver',
        email: driverEmail,
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543202',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driverToken = driverReg.data?.data?.token;
    const driverId = driverReg.data?.data?.user?._id;

    // 2. Create Vehicle for Driver
    const vehRes = await request('/vehicles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${driverToken}` },
      body: JSON.stringify({
        make: 'Tata',
        model: 'Nexon EV',
        year: 2024,
        registrationNumber: `DL01${String(runId).slice(-6)}`,
        batteryCapacity: 40.5,
        connectorType: 'CCS2'
      })
    });
    const vehicleId = vehRes.data.data.vehicle._id;

    // 3. Create Approved Charger for Host
    const chargerDoc = new Charger({
      host: hostId,
      title: 'Payment Audit Fast Charger',
      address: 'Sector 62',
      city: 'Noida',
      state: 'Uttar Pradesh',
      postalCode: '201301',
      location: { type: 'Point', coordinates: [77.36, 28.62] },
      chargerType: 'DC_FAST',
      connectorType: 'CCS2',
      powerOutput: 50,
      pricing: {
        pricingType: 'PER_KWH',
        amount: 15,
        currency: 'INR'
      },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED',
      isPublic: true,
      availabilitySchedule: {
        timezone: 'Asia/Kolkata',
        weeklySchedule: {
          monday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
          tuesday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
          wednesday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
          thursday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
          friday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
          saturday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
          sunday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] }
        }
      }
    });
    await chargerDoc.save();
    const chargerId = chargerDoc._id;

    await ChargerSchedule.create({
      charger: chargerId,
      timezone: 'Asia/Kolkata',
      weeklySchedule: {
        monday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
        tuesday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
        wednesday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
        thursday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
        friday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
        saturday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] },
        sunday: { enabled: true, windows: [{ startTime: '00:00', endTime: '23:59' }] }
      }
    });

    // ==========================================
    // AUDIT TESTS
    // ==========================================

    // Test 1: Payment Gateway Config endpoint security
    await test('GET /api/payments/config returns gateway status without leaking secrets', async () => {
      const res = await request('/payments/config', { method: 'GET' });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const data = res.data.data;
      if (typeof data.isConfigured !== 'boolean') throw new Error('isConfigured boolean missing');
      if (data.keySecret || res.data.keySecret) throw new Error('CRITICAL: Payment secret key leaked in public config!');
      const methodIds = data.supportedMethods.map(m => (typeof m === 'string' ? m : m.id));
      if (!methodIds.includes('PAY_ON_ARRIVAL') || !methodIds.includes('UPI')) {
        throw new Error('Expected supported methods PAY_ON_ARRIVAL and UPI in config');
      }
    });

    // Test 2: Booking with PAY_ON_ARRIVAL method
    let poaBookingId = null;
    await test('POST /api/bookings with PAY_ON_ARRIVAL creates confirmed unpaid booking', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({
          chargerId,
          vehicleId,
          date: tomorrow,
          startTime: '08:00',
          endTime: '09:00',
          paymentMethod: 'PAY_ON_ARRIVAL'
        })
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      const booking = res.data.data.booking;
      poaBookingId = booking._id;
      if (booking.status !== 'CONFIRMED') throw new Error(`Expected CONFIRMED status, got ${booking.status}`);
      if (booking.paymentStatus !== 'UNPAID') throw new Error(`Expected UNPAID paymentStatus, got ${booking.paymentStatus}`);
      if (booking.paymentMethod !== 'PAY_ON_ARRIVAL') throw new Error(`Expected PAY_ON_ARRIVAL, got ${booking.paymentMethod}`);
    });

    // Test 3: Booking with UPI method persists method preference
    let upiBookingId = null;
    await test('POST /api/bookings with UPI persists method and preserves pricing', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({
          chargerId,
          vehicleId,
          date: tomorrow,
          startTime: '09:30',
          endTime: '10:30',
          paymentMethod: 'UPI'
        })
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
      const booking = res.data.data.booking;
      upiBookingId = booking._id;
      if (booking.paymentMethod !== 'UPI') throw new Error(`Expected UPI paymentMethod, got ${booking.paymentMethod}`);
      if (booking.paymentStatus !== 'UNPAID') throw new Error(`Expected UNPAID paymentStatus, got ${booking.paymentStatus}`);
    });

    // Test 4: Server-Side Amount Enforcement (Never Trust Client Amount)
    let upiOrderId = null;
    let upiPaymentId = null;
    await test('POST /api/payments/create-order calculates amount server-side & rejects client tampering', async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({
          bookingId: upiBookingId,
          method: 'UPI',
          amount: 1, // Tampered client price!
          paymentStatus: 'PAID' // Tampered status!
        })
      });

      // The validator rejects forbidden 'paymentStatus' / accepts legitimate request with server-calculated amount
      // If validation error occurred due to forbidden field, re-call with legitimate fields
      let legitimateRes = res;
      if (res.status === 400) {
        legitimateRes = await request('/payments/create-order', {
          method: 'POST',
          headers: { Authorization: `Bearer ${driverToken}` },
          body: JSON.stringify({
            bookingId: upiBookingId,
            method: 'UPI'
          })
        });
      }

      if (legitimateRes.status !== 201) {
        throw new Error(`Expected 201, got ${legitimateRes.status}: ${JSON.stringify(legitimateRes.data)}`);
      }

      const orderData = legitimateRes.data.data;
      upiOrderId = orderData.orderId;
      upiPaymentId = orderData.paymentId;

      // Ensure server amount is greater than the tampered 1 INR
      if (orderData.amount <= 1) {
        throw new Error(`Security breach: Client tampered amount ${orderData.amount} was accepted`);
      }

      const paymentDoc = await Payment.findById(upiPaymentId);
      if (paymentDoc.method !== 'UPI') throw new Error(`Expected payment method UPI, got ${paymentDoc.method}`);
      if (paymentDoc.status !== 'CREATED') throw new Error(`Expected status CREATED, got ${paymentDoc.status}`);
    });

    // Test 5: Signature Verification Rejection (Tampered / Invalid Signature)
    await test('POST /api/payments/verify rejects tampered HMAC signature with 400', async () => {
      const res = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({
          paymentId: upiPaymentId,
          providerOrderId: upiOrderId,
          providerPaymentId: 'pay_tampered_123',
          providerSignature: 'bogus_sha256_signature_hex_value'
        })
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      const paymentDoc = await Payment.findById(upiPaymentId);
      if (paymentDoc.status !== 'FAILED') {
        throw new Error(`Expected payment status FAILED, got ${paymentDoc.status}`);
      }
    });

    // Test 6: Valid HMAC Signature Verification & State Transitions
    await test('POST /api/payments/verify validates authentic HMAC and marks PAID', async () => {
      // Re-create order for valid verification
      const createRes = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({ bookingId: upiBookingId, method: 'UPI' })
      });
      const orderData = createRes.data.data;
      const validPaymentId = 'pay_audit_' + crypto.randomBytes(6).toString('hex');
      const payload = `${orderData.orderId}|${validPaymentId}`;
      const testSecret = (process.env.RAZORPAY_KEY_SECRET || 'test_secret_key').trim();
      const validSignature = crypto.createHmac('sha256', testSecret).update(payload).digest('hex');

      const res = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({
          paymentId: orderData.paymentId,
          providerOrderId: orderData.orderId,
          providerPaymentId: validPaymentId,
          providerSignature: validSignature
        })
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}: ${JSON.stringify(res.data)}`);

      // Verify DB updates
      const updatedPayment = await Payment.findById(orderData.paymentId);
      if (updatedPayment.status !== 'PAID') throw new Error(`Expected Payment status PAID, got ${updatedPayment.status}`);
      if (!updatedPayment.paidAt) throw new Error('Expected paidAt date on payment record');

      const updatedBooking = await Booking.findById(upiBookingId);
      if (updatedBooking.paymentStatus !== 'PAID') {
        throw new Error(`Expected Booking paymentStatus PAID, got ${updatedBooking.paymentStatus}`);
      }
    });

    // Test 7: Duplicate Payment Verification Idempotency
    await test('POST /api/payments/verify is idempotent for already confirmed payments', async () => {
      const orderDoc = await Payment.findOne({ booking: upiBookingId, status: 'PAID' });
      const payload = `${orderDoc.providerOrderId}|${orderDoc.providerPaymentId}`;
      const sigSecret = (process.env.RAZORPAY_KEY_SECRET || 'test_secret_key').trim();
      const sig = crypto.createHmac('sha256', sigSecret).update(payload).digest('hex');

      const res = await request('/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({
          paymentId: orderDoc._id,
          providerOrderId: orderDoc.providerOrderId,
          providerPaymentId: orderDoc.providerPaymentId,
          providerSignature: sig
        })
      });

      if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
      if (res.data?.data?.payment?.status !== 'PAID') {
        throw new Error(`Expected payment status PAID, got ${res.data?.data?.payment?.status}`);
      }
    });

    // Test 8: Cannot Create Order for Already Paid Booking
    await test('POST /api/payments/create-order returns 400 for already paid booking', async () => {
      const res = await request('/payments/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({ bookingId: upiBookingId })
      });

      if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
    });

  } catch (err) {
    console.error('Audit suite encountered unexpected error:', err);
  } finally {
    if (serverInstance) serverInstance.close();
    await mongoose.connection.close();
    if (mongoServer) await mongoServer.stop();

    console.log('\n========================================');
    console.log(`PAYMENT FLOW AUDIT: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================\n');

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

runPaymentFlowAudit();
