import mongoose from 'mongoose';
import axios from 'axios';
import { User, Charger, Vehicle, Booking } from '../src/models/index.js';

const BASE_URL = 'http://localhost:5000/api';

const runBookingAudit = async () => {
  console.log('====================================================');
  console.log('   EV-SHARE: BOOK A SLOT END-TO-END VERIFICATION    ');
  console.log('====================================================');

  await mongoose.connect('mongodb://localhost:27017/ev_share');

  const client = axios.create({ baseURL: BASE_URL, timeout: 5000 });
  client.interceptors.response.use((r) => r.data);

  let passed = 0;
  let total = 0;

  const test = async (name, fn) => {
    total++;
    try {
      await fn();
      console.log(`✓ [PASS ${total}] ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ [FAIL ${total}] ${name}`);
      console.error(`  Error: ${err.message}`);
    }
  };

  try {
    // 1. Find or verify an active, approved charger in DB
    const charger = await Charger.findOne({ status: 'ACTIVE', verificationStatus: 'APPROVED' });
    if (!charger) {
      throw new Error('No ACTIVE and APPROVED charger found in DB for testing.');
    }
    console.log(`Using Station: "${charger.title}" (ID: ${charger._id})`);

    // 2. Register fresh test driver
    const timestamp = Date.now();
    const testDriverEmail = `e2e_driver_${timestamp}@evshare.com`;
    const randDigits = Math.floor(100000000 + Math.random() * 900000000);
    const testDriverMobile = `9${randDigits}`;
    let driverToken;
    let driverUser;

    await test('Register fresh test driver with role="driver"', async () => {
      const regRes = await client.post('/auth/register', {
        name: 'E2E Booking Driver',
        email: testDriverEmail,
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        mobile: testDriverMobile,
        vehicleName: 'Hyundai Ioniq 5',
        connectorType: 'CCS2'
      });
      if (!regRes.success) throw new Error('Registration failed');
      driverToken = regRes.data.token;
      driverUser = regRes.data.user;
      client.defaults.headers.common['Authorization'] = `Bearer ${driverToken}`;
      if (!driverToken || driverUser.role !== 'driver') throw new Error('Driver token or role invalid');
    });

    // 3. Register vehicle for driver
    let vehicleId;
    await test('Register an electric vehicle (primary EV) for the driver', async () => {
      const vehRes = await client.post('/vehicles', {
        make: 'Hyundai',
        model: 'Ioniq 5',
        year: 2024,
        registrationNumber: `DL02EV${Math.floor(1000 + Math.random() * 9000)}`,
        batteryCapacity: 72.6,
        connectorType: 'CCS2',
        isPrimary: true
      });
      if (!vehRes.success) throw new Error('Vehicle registration failed');
      vehicleId = vehRes.data.vehicle._id;
      if (!vehicleId) throw new Error('No vehicle ID returned');
    });

    // 4. Test availability API endpoint with tomorrow's date
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    let openSlot;

    await test('Query available slots for charger via GET /api/chargers/:id/availability', async () => {
      const availRes = await client.get(`/chargers/${charger._id}/availability`, {
        params: { date: tomorrowStr, duration: 60 }
      });
      // The fix handles both availRes.data and availRes.data.data
      const availData = availRes.data?.data !== undefined ? availRes.data.data : availRes.data;
      if (!availData) throw new Error('No availability data object received');
      if (typeof availData.available !== 'boolean') throw new Error('Available property missing or non-boolean');
      if (!Array.isArray(availData.slots) || availData.slots.length === 0) {
        throw new Error('No slots array returned in availability payload');
      }

      openSlot = availData.slots.find((s) => s.available);
      if (!openSlot) throw new Error('No open slot found in operational schedule');
      console.log(`   Found Open Slot: ${openSlot.startTime} - ${openSlot.endTime} on ${tomorrowStr}`);
    });

    // 5. Test booking creation via POST /api/bookings
    let createdBooking;
    await test('Reserve open slot via POST /api/bookings', async () => {
      const bookRes = await client.post('/bookings', {
        chargerId: charger._id.toString(),
        vehicleId: vehicleId.toString(),
        date: tomorrowStr,
        startTime: openSlot.startTime,
        endTime: openSlot.endTime
      });
      if (!bookRes.success) throw new Error('Booking response was not marked success');
      createdBooking = bookRes.data?.booking;
      if (!createdBooking) throw new Error('No booking returned in response');
      if (createdBooking.status !== 'CONFIRMED') throw new Error(`Expected CONFIRMED, got ${createdBooking.status}`);
      if (!createdBooking.bookingCode) throw new Error('No bookingCode generated');
      console.log(`   Confirmed Booking Code: ${createdBooking.bookingCode}`);
    });

    // 6. Verify booking persistence in MongoDB
    await test('Verify booking persistence and fields in MongoDB database', async () => {
      const dbBooking = await Booking.findById(createdBooking._id);
      if (!dbBooking) throw new Error('Booking not found in MongoDB');
      if (dbBooking.bookingCode !== createdBooking.bookingCode) throw new Error('Booking code mismatch in DB');
      if (dbBooking.driver.toString() !== driverUser._id.toString()) throw new Error('Driver ID mismatch in DB');
      if (dbBooking.charger.toString() !== charger._id.toString()) throw new Error('Charger ID mismatch in DB');
      if (dbBooking.vehicle.toString() !== vehicleId.toString()) throw new Error('Vehicle ID mismatch in DB');
      if (dbBooking.pricingSnapshot?.totalAmount === undefined) throw new Error('Pricing snapshot totalAmount missing');
    });

    // 7. Verify booking appears in driver's My Bookings endpoint
    await test('Verify booking listed in driver\'s GET /api/bookings/my', async () => {
      const myBookingsRes = await client.get('/bookings/my');
      const list = myBookingsRes.data?.bookings || [];
      const found = list.find((b) => b._id.toString() === createdBooking._id.toString());
      if (!found) throw new Error('Newly created booking not found in GET /api/bookings/my');
      if (found.bookingCode !== createdBooking.bookingCode) throw new Error('Booking code mismatch in my bookings');
    });

    // 8. Verify booking details via GET /api/bookings/:id
    await test('Verify single booking details retrieved via GET /api/bookings/:id', async () => {
      const detailRes = await client.get(`/bookings/${createdBooking._id}`);
      const b = detailRes.data?.booking;
      if (!b) throw new Error('Booking detail not returned');
      if (b.status !== 'CONFIRMED') throw new Error('Booking detail status mismatch');
    });

    // 9. Prevent Double-Booking: Verify duplicate slot reservation throws 409 Conflict
    await test('Prevent double-booking: duplicate slot reservation throws 409 Conflict', async () => {
      try {
        await client.post('/bookings', {
          chargerId: charger._id.toString(),
          vehicleId: vehicleId.toString(),
          date: tomorrowStr,
          startTime: openSlot.startTime,
          endTime: openSlot.endTime
        });
        throw new Error('Duplicate booking was erroneously allowed!');
      } catch (err) {
        if (err.message.includes('erroneously allowed')) throw err;
        // Status should be 409
        const status = err.response?.status || err.status;
        if (status !== 409) {
          throw new Error(`Expected HTTP 409 Conflict, got ${status}: ${err.message}`);
        }
      }
    });

    // 10. Rejection of booking in the past
    await test('Reject booking in the past with 400 Bad Request', async () => {
      try {
        await client.post('/bookings', {
          chargerId: charger._id.toString(),
          vehicleId: vehicleId.toString(),
          date: '2020-01-01',
          startTime: '10:00',
          endTime: '11:00'
        });
        throw new Error('Past booking was erroneously allowed!');
      } catch (err) {
        if (err.message.includes('erroneously allowed')) throw err;
        const status = err.response?.status || err.status;
        if (status !== 400) {
          throw new Error(`Expected HTTP 400 Bad Request, got ${status}: ${err.message}`);
        }
      }
    });

    // 11. Rejection when vehicleId is missing or doesn't belong to driver
    await test('Reject booking when vehicleId is missing with 400 Bad Request', async () => {
      try {
        await client.post('/bookings', {
          chargerId: charger._id.toString(),
          date: tomorrowStr,
          startTime: '14:00',
          endTime: '15:00'
        });
        throw new Error('Booking without vehicle was erroneously allowed!');
      } catch (err) {
        if (err.message.includes('erroneously allowed')) throw err;
        const status = err.response?.status || err.status;
        if (status !== 400) {
          throw new Error(`Expected HTTP 400 Bad Request, got ${status}: ${err.message}`);
        }
      }
    });

  } finally {
    await mongoose.disconnect();
    console.log('====================================================');
    console.log(`TEST SUMMARY: ${passed}/${total} PASSED (${passed === total ? '100% SUCCESS' : 'FAILURES DETECTED'})`);
    console.log('====================================================');
  }
};

runBookingAudit().catch((err) => {
  console.error('Fatal audit failure:', err);
  process.exit(1);
});
