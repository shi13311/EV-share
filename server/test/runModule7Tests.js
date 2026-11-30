import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import http from 'http';
import app from '../src/app.js';
import {
  User,
  Vehicle,
  Charger,
  ChargerSchedule,
  AvailabilityException,
  Booking
} from '../src/models/index.js';
import {
  acquireLock,
  releaseLock,
  acquireBookingLock,
  buildBookingLockKey,
  setSimulatedRedisFailure
} from '../src/services/lock.service.js';
import { getCache, setCache } from '../src/services/cache.service.js';

let mongoServer;
let server;
let baseUrl;

const runTests = async () => {
  console.log('--- STARTING MODULE 7 TEST SUITE: BOOKING & RESERVATION SYSTEM ---');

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
    // SEED USERS & CHARGERS & VEHICLES
    // ----------------------------------------------------
    // 1. Host 1
    const host1Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Alice',
        email: 'alice@host.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543201',
        role: 'host',
        chargerLocation: 'Barakhamba Road, New Delhi',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const host1Token = host1Res.data.data.token;
    const host1Id = host1Res.data.data.user._id;

    // 2. Host 2
    const host2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Bob',
        email: 'bob@host.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543202',
        role: 'host',
        chargerLocation: 'Sector 62, Noida',
        availableConnectors: ['CCS2']
      })
    });
    const host2Token = host2Res.data.data.token;
    const host2Id = host2Res.data.data.user._id;

    // 3. Driver 1
    const driver1Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Charlie',
        email: 'charlie@driver.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543203',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driver1Token = driver1Res.data.data.token;
    const driver1Id = driver1Res.data.data.user._id;

    // 4. Driver 2
    const driver2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver David',
        email: 'david@driver.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543204',
        role: 'driver',
        vehicleName: 'MG ZS EV',
        connectorType: 'CCS2'
      })
    });
    const driver2Token = driver2Res.data.data.token;
    const driver2Id = driver2Res.data.data.user._id;

    // 5. Driver 1 Vehicle
    const v1Res = await request('/vehicles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${driver1Token}` },
      body: JSON.stringify({
        make: 'Tata',
        model: 'Nexon EV',
        year: 2023,
        registrationNumber: 'DL01EV1111',
        connectorType: 'CCS2',
        chargingType: 'DC',
        batteryCapacity: 40.5
      })
    });
    const vehicle1Id = v1Res.data.data.vehicle._id;

    // 6. Driver 2 Vehicle
    const v2Res = await request('/vehicles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${driver2Token}` },
      body: JSON.stringify({
        make: 'MG',
        model: 'ZS EV',
        year: 2024,
        registrationNumber: 'DL01EV2222',
        connectorType: 'CCS2',
        chargingType: 'DC',
        batteryCapacity: 50.3
      })
    });
    const vehicle2Id = v2Res.data.data.vehicle._id;

    // 7. Host 1 Charger (Active & Approved)
    const charger1 = await Charger.create({
      host: host1Id,
      title: 'Alice Super Charger',
      description: 'Convenient home AC charger in South Delhi',
      chargerType: 'HOME_AC',
      connectorType: 'CCS2',
      powerOutput: 7.4,
      chargingSpeed: 'NORMAL',
      pricing: { type: 'PER_HOUR', amount: 120, currency: 'INR' },
      address: '10 Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      location: { type: 'Point', coordinates: [77.2167, 28.6315] },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    });
    const charger1Id = charger1._id.toString();

    // Default 09:00 - 21:00 schedule for Charger 1
    await ChargerSchedule.create({
      charger: charger1Id,
      timezone: 'Asia/Kolkata',
      weeklySchedule: {
        monday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        tuesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        wednesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        thursday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        friday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        saturday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        sunday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] }
      }
    });

    // 8. Host 2 Charger
    const charger2 = await Charger.create({
      host: host2Id,
      title: 'Bob Wallbox station',
      description: 'Fast wallbox charger in Gurgaon',
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 11.0,
      chargingSpeed: 'FAST',
      pricing: { type: 'PER_HOUR', amount: 150, currency: 'INR' },
      address: '22 Cyber City',
      city: 'Gurugram',
      state: 'Haryana',
      postalCode: '122002',
      location: { type: 'Point', coordinates: [77.0878, 28.4986] },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    });
    const charger2Id = charger2._id.toString();

    await ChargerSchedule.create({
      charger: charger2Id,
      timezone: 'Asia/Kolkata',
      weeklySchedule: {
        monday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        tuesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        wednesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        thursday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        friday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        saturday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] },
        sunday: { enabled: true, windows: [{ startTime: '09:00', endTime: '21:00' }] }
      }
    });

    // Dynamic future test date (14 days ahead) for evergreen automated testing
    const baseNow = new Date();
    const futureDateObj = new Date(baseNow.getTime() + 14 * 86400000);
    const toDateStr = (d) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    const testDate = toDateStr(futureDateObj);

    let sharedBookingId = null;
    let sharedBookingCode = null;

    // ====================================================
    // TEST 1: Driver creates valid booking
    // ====================================================
    await test('Driver creates valid booking', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '10:00',
          endTime: '11:00'
        })
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (!res.data.data?.booking) throw new Error('Expected booking in response data');
      if (res.data.data.booking.status !== 'CONFIRMED') throw new Error(`Expected CONFIRMED status, got ${res.data.data.booking.status}`);
      if (!res.data.data.booking.bookingCode?.startsWith('EVS-')) throw new Error('Expected bookingCode starting with EVS-');

      sharedBookingId = res.data.data.booking._id;
      sharedBookingCode = res.data.data.booking.bookingCode;
    });

    // ====================================================
    // TEST 2: Unauthenticated user cannot create booking
    // ====================================================
    await test('Unauthenticated user cannot create booking', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '11:00',
          endTime: '12:00'
        })
      });
      if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
    });

    // ====================================================
    // TEST 3: Host cannot create Driver booking
    // ====================================================
    await test('Host cannot create Driver booking', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '11:00',
          endTime: '12:00'
        })
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    // ====================================================
    // TEST 4: Driver cannot use another user's vehicle
    // ====================================================
    await test("Driver cannot use another user's vehicle", async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle2Id, // David's vehicle
          date: testDate,
          startTime: '11:00',
          endTime: '12:00'
        })
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    // ====================================================
    // TEST 5: Inactive charger rejected
    // ====================================================
    await test('Inactive charger rejected', async () => {
      const inactiveCharger = await Charger.create({
        host: host1Id,
        title: 'Inactive Station',
        chargerType: 'HOME_AC',
        connectorType: 'CCS2',
        powerOutput: 3.3,
        chargingSpeed: 'SLOW',
        pricing: { type: 'PER_HOUR', amount: 50 },
        address: '1 Closed Ln',
        city: 'Delhi',
        state: 'Delhi',
        postalCode: '110001',
        location: { type: 'Point', coordinates: [77.2, 28.6] },
        status: 'INACTIVE',
        verificationStatus: 'APPROVED'
      });

      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: inactiveCharger._id.toString(),
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '11:00',
          endTime: '12:00'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 6: Unapproved charger rejected
    // ====================================================
    await test('Unapproved charger rejected', async () => {
      const unapprovedCharger = await Charger.create({
        host: host1Id,
        title: 'Unapproved Station',
        chargerType: 'HOME_AC',
        connectorType: 'CCS2',
        powerOutput: 3.3,
        chargingSpeed: 'SLOW',
        pricing: { type: 'PER_HOUR', amount: 50 },
        address: '2 Pending St',
        city: 'Delhi',
        state: 'Delhi',
        postalCode: '110001',
        location: { type: 'Point', coordinates: [77.2, 28.6] },
        status: 'ACTIVE',
        verificationStatus: 'PENDING'
      });

      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: unapprovedCharger._id.toString(),
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '11:00',
          endTime: '12:00'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 7: Slot outside availability rejected
    // ====================================================
    await test('Slot outside availability rejected', async () => {
      // Charger operational hours are 09:00 - 21:00. Request 22:00 - 23:00.
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '22:00',
          endTime: '23:00'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 8: Past slot rejected
    // ====================================================
    await test('Past slot rejected', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: '2020-01-01',
          startTime: '10:00',
          endTime: '11:00'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 9: Invalid duration rejected
    // ====================================================
    await test('Invalid duration rejected', async () => {
      // startTime >= endTime
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '14:00',
          endTime: '14:00'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 10: Invalid date rejected
    // ====================================================
    await test('Invalid date rejected', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: 'not-a-date',
          startTime: '10:00',
          endTime: '11:00'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 11: Invalid time rejected
    // ====================================================
    await test('Invalid time rejected', async () => {
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '25:99',
          endTime: '26:00'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 12: Booking price snapshot created
    // ====================================================
    await test('Booking price snapshot created', async () => {
      const b = await Booking.findById(sharedBookingId);
      if (!b.pricingSnapshot) throw new Error('Missing pricingSnapshot');
      if (b.pricingSnapshot.pricingType !== 'PER_HOUR') throw new Error(`Unexpected pricingType: ${b.pricingSnapshot.pricingType}`);
      if (b.pricingSnapshot.amount !== 120) throw new Error(`Unexpected amount: ${b.pricingSnapshot.amount}`);
      if (b.pricingSnapshot.totalAmount !== 120) throw new Error(`Unexpected totalAmount: ${b.pricingSnapshot.totalAmount}`);
    });

    // ====================================================
    // TEST 13: Charger snapshot created
    // ====================================================
    await test('Charger snapshot created', async () => {
      const b = await Booking.findById(sharedBookingId);
      if (!b.chargerSnapshot) throw new Error('Missing chargerSnapshot');
      if (b.chargerSnapshot.title !== 'Alice Super Charger') throw new Error(`Unexpected title: ${b.chargerSnapshot.title}`);
      if (b.chargerSnapshot.city !== 'New Delhi') throw new Error(`Unexpected city: ${b.chargerSnapshot.city}`);
      if (b.chargerSnapshot.connectorType !== 'CCS2') throw new Error(`Unexpected connector: ${b.chargerSnapshot.connectorType}`);
    });

    // ====================================================
    // TEST 14: Vehicle snapshot created
    // ====================================================
    await test('Vehicle snapshot created', async () => {
      const b = await Booking.findById(sharedBookingId);
      if (!b.vehicleSnapshot) throw new Error('Missing vehicleSnapshot');
      if (b.vehicleSnapshot.make !== 'Tata') throw new Error(`Unexpected make: ${b.vehicleSnapshot.make}`);
      if (b.vehicleSnapshot.model !== 'Nexon EV') throw new Error(`Unexpected model: ${b.vehicleSnapshot.model}`);
      if (b.vehicleSnapshot.registrationNumber !== 'DL01EV1111') throw new Error(`Unexpected reg: ${b.vehicleSnapshot.registrationNumber}`);
    });

    // ====================================================
    // TEST 15: Driver can see own bookings
    // ====================================================
    await test('Driver can see own bookings', async () => {
      const res = await request('/bookings/my', {
        headers: { Authorization: `Bearer ${driver1Token}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data?.bookings) || res.data.data.bookings.length === 0) {
        throw new Error('Expected non-empty bookings array');
      }
      if (res.data.data.bookings[0]._id !== sharedBookingId.toString()) {
        throw new Error('Expected sharedBookingId in driver bookings');
      }
    });

    // ====================================================
    // TEST 16: Driver cannot see another Driver's booking
    // ====================================================
    await test("Driver cannot see another Driver's booking", async () => {
      // Driver 2 attempts to get Driver 1's booking
      const res = await request(`/bookings/${sharedBookingId}`, {
        headers: { Authorization: `Bearer ${driver2Token}` }
      });
      if (res.status !== 404) throw new Error(`Expected 404 (prevent leakage), got ${res.status}`);
    });

    // ====================================================
    // TEST 17: Host can see own charger bookings
    // ====================================================
    await test('Host can see own charger bookings', async () => {
      const res = await request('/host/bookings', {
        headers: { Authorization: `Bearer ${host1Token}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!Array.isArray(res.data.data?.bookings) || res.data.data.bookings.length === 0) {
        throw new Error('Expected non-empty host bookings');
      }
      if (res.data.data.bookings[0]._id !== sharedBookingId.toString()) {
        throw new Error('Host 1 should see booking for charger 1');
      }
    });

    // ====================================================
    // TEST 18: Host cannot see another Host's booking
    // ====================================================
    await test("Host cannot see another Host's booking", async () => {
      // Host 2 attempts to view booking on Host 1's charger
      const res = await request(`/host/bookings/${sharedBookingId}`, {
        headers: { Authorization: `Bearer ${host2Token}` }
      });
      if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
    });

    // ====================================================
    // TEST 19: Driver can cancel own valid booking
    // ====================================================
    let cancellableBookingId = null;
    await test('Driver can cancel own valid booking', async () => {
      // Create a new booking to cancel
      const createRes = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '13:00',
          endTime: '14:00'
        })
      });
      cancellableBookingId = createRes.data.data.booking._id;

      const cancelRes = await request(`/bookings/${cancellableBookingId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ reason: 'Trip rescheduled' })
      });
      if (cancelRes.status !== 200) throw new Error(`Expected 200, got ${cancelRes.status}: ${JSON.stringify(cancelRes.data)}`);
      if (cancelRes.data.data.booking.status !== 'CANCELLED') throw new Error('Expected CANCELLED status');
      if (cancelRes.data.data.booking.cancellation?.reason !== 'Trip rescheduled') throw new Error('Expected cancellation reason');
    });

    // ====================================================
    // TEST 20: Driver cannot cancel another user's booking
    // ====================================================
    await test("Driver cannot cancel another user's booking", async () => {
      const res = await request(`/bookings/${sharedBookingId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driver2Token}` },
        body: JSON.stringify({ reason: 'Malicious cancel' })
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    // ====================================================
    // TEST 21: Completed booking cannot be cancelled
    // ====================================================
    await test('Completed booking cannot be cancelled', async () => {
      const completedBooking = await Booking.create({
        bookingCode: 'EVS-CMP001',
        driver: driver1Id,
        host: host1Id,
        charger: charger1Id,
        vehicle: vehicle1Id,
        date: '2026-10-01',
        startTime: '10:00',
        endTime: '11:00',
        startAt: new Date('2026-10-01T10:00:00Z'),
        endAt: new Date('2026-10-01T11:00:00Z'),
        durationMinutes: 60,
        status: 'COMPLETED',
        pricingSnapshot: { pricingType: 'PER_HOUR', amount: 100, subtotal: 100, totalAmount: 100 },
        chargerSnapshot: { title: 'T', address: 'A', city: 'C', connectorType: 'CCS2', chargerType: 'HOME_AC', powerOutput: 7 },
        vehicleSnapshot: { make: 'M', model: 'M', registrationNumber: 'R', connectorType: 'CCS2' }
      });

      const res = await request(`/bookings/${completedBooking._id}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ reason: 'Cancel past' })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    });

    // ====================================================
    // TEST 22: Cancellation window works
    // ====================================================
    await test('Cancellation window works', async () => {
      // Booking starting in 10 minutes (less than 30 minute cutoff)
      const now = new Date();
      const tenMinutesFromNow = new Date(now.getTime() + 10 * 60 * 1000);
      const pastCutoffBooking = await Booking.create({
        bookingCode: 'EVS-CUT001',
        driver: driver1Id,
        host: host1Id,
        charger: charger1Id,
        vehicle: vehicle1Id,
        date: testDate,
        startTime: '15:00',
        endTime: '16:00',
        startAt: tenMinutesFromNow,
        endAt: new Date(tenMinutesFromNow.getTime() + 60 * 60 * 1000),
        durationMinutes: 60,
        status: 'CONFIRMED',
        pricingSnapshot: { pricingType: 'PER_HOUR', amount: 100, subtotal: 100, totalAmount: 100 },
        chargerSnapshot: { title: 'T', address: 'A', city: 'C', connectorType: 'CCS2', chargerType: 'HOME_AC', powerOutput: 7 },
        vehicleSnapshot: { make: 'M', model: 'M', registrationNumber: 'R', connectorType: 'CCS2' }
      });

      const res = await request(`/bookings/${pastCutoffBooking._id}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ reason: 'Late cancel' })
      });
      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
      if (!res.data.message?.includes('Cancellation is no longer available')) {
        throw new Error(`Unexpected message: ${res.data.message}`);
      }
    });

    // ====================================================
    // TEST 23: Cancelled booking releases availability
    // ====================================================
    await test('Cancelled booking releases availability', async () => {
      // cancellableBooking was 13:00 - 14:00 on testDate. Now that it is cancelled,
      // driver2 should be able to book 13:00 - 14:00!
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver2Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle2Id,
          date: testDate,
          startTime: '13:00',
          endTime: '14:00'
        })
      });
      if (res.status !== 201) throw new Error(`Expected 201 after cancellation release, got ${res.status}: ${JSON.stringify(res.data)}`);
    });

    // ====================================================
    // TEST 24: Availability cache invalidates after booking
    // ====================================================
    await test('Availability cache invalidates after booking', async () => {
      // Set dummy cache for charger
      const dummyKey = `evshare:availability:${charger1Id}:${testDate}:60`;
      await setCache(dummyKey, { cached: true }, 60);

      // Create new booking at 17:00 - 18:00
      await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '17:00',
          endTime: '18:00'
        })
      });

      // Cache should be cleared
      const cached = await getCache(dummyKey);
      if (cached !== null) throw new Error('Expected cache key to be cleared after booking creation');
    });

    // ====================================================
    // TEST 25: Availability cache invalidates after cancellation
    // ====================================================
    await test('Availability cache invalidates after cancellation', async () => {
      const bRes = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '19:00',
          endTime: '20:00'
        })
      });
      const bId = bRes.data.data.booking._id;

      // Seed dummy cache
      const dummyKey = `evshare:availability:${charger1Id}:${testDate}:60`;
      await setCache(dummyKey, { cached: true }, 60);

      // Cancel
      await request(`/bookings/${bId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ reason: 'Test cache clear' })
      });

      const cached = await getCache(dummyKey);
      if (cached !== null) throw new Error('Expected cache key to be cleared after booking cancellation');
    });

    // ====================================================
    // TEST 26: Redis lock prevents simultaneous booking attempts
    // ====================================================
    await test('Redis lock prevents simultaneous booking attempts', async () => {
      const lockKey = buildBookingLockKey(charger1Id, new Date(`${testDate}T09:00:00Z`), new Date(`${testDate}T10:00:00Z`));
      const token1 = await acquireBookingLock(lockKey, 30);
      if (!token1) throw new Error('Failed to acquire initial lock');

      let lockedErr = null;
      try {
        await acquireBookingLock(lockKey, 30);
      } catch (err) {
        lockedErr = err;
      }

      await releaseLock(lockKey, token1);

      if (!lockedErr) throw new Error('Second lock attempt should have thrown an error');
      if (lockedErr.statusCode !== 409) throw new Error(`Expected 409 Conflict, got ${lockedErr.statusCode}`);
    });

    // ====================================================
    // TEST 27: Second concurrent request receives 409
    // ====================================================
    await test('Second concurrent request receives 409', async () => {
      // Fire two concurrent requests for the exact same slot
      const [r1, r2] = await Promise.all([
        request('/bookings', {
          method: 'POST',
          headers: { Authorization: `Bearer ${driver1Token}` },
          body: JSON.stringify({
            chargerId: charger1Id,
            vehicleId: vehicle1Id,
            date: testDate,
            startTime: '11:00',
            endTime: '12:00'
          })
        }),
        request('/bookings', {
          method: 'POST',
          headers: { Authorization: `Bearer ${driver2Token}` },
          body: JSON.stringify({
            chargerId: charger1Id,
            vehicleId: vehicle2Id,
            date: testDate,
            startTime: '11:00',
            endTime: '12:00'
          })
        })
      ]);

      const statuses = [r1.status, r2.status];
      if (!statuses.includes(201) || !statuses.includes(409)) {
        throw new Error(`Expected one 201 and one 409, got statuses: [${r1.status}, ${r2.status}]`);
      }
    });

    // ====================================================
    // TEST 28: Lock owner can release lock
    // ====================================================
    await test('Lock owner can release lock', async () => {
      const key = 'test:lock:owner';
      const token = await acquireLock(key, 10);
      const released = await releaseLock(key, token);
      if (!released) throw new Error('Owner failed to release lock');
    });

    // ====================================================
    // TEST 29: Non-owner cannot release lock
    // ====================================================
    await test('Non-owner cannot release lock', async () => {
      const key = 'test:lock:nonowner';
      const token = await acquireLock(key, 10);
      const wrongRelease = await releaseLock(key, 'wrong-token-abc');
      if (wrongRelease !== false) throw new Error('Non-owner should not be able to release lock');
      await releaseLock(key, token); // Clean up
    });

    // ====================================================
    // TEST 30: Redis failure does not result in unsafe booking creation
    // ====================================================
    await test('Redis failure does not result in unsafe booking creation', async () => {
      const countBefore = await Booking.countDocuments();
      setSimulatedRedisFailure(true);

      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '20:00',
          endTime: '21:00'
        })
      });

      setSimulatedRedisFailure(false);

      if (res.status !== 503) throw new Error(`Expected 503, got ${res.status}`);
      const countAfter = await Booking.countDocuments();
      if (countAfter !== countBefore) throw new Error('Booking was created despite Redis failure');
    });

    // ====================================================
    // TEST 31: Database transaction rolls back correctly
    // ====================================================
    await test('Database transaction rolls back correctly', async () => {
      const countBefore = await Booking.countDocuments();

      // Trigger an intentional error (invalid vehicle ID format during processing)
      const res = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger1Id,
          vehicleId: 'invalid-id-format',
          date: testDate,
          startTime: '20:00',
          endTime: '21:00'
        })
      });

      if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
      const countAfter = await Booking.countDocuments();
      if (countAfter !== countBefore) throw new Error('Database transaction failed to rollback on error');
    });

    // ====================================================
    // TEST 32: Two simultaneous requests for the same exact slot cannot both succeed
    // ====================================================
    await test('Two simultaneous requests for the same exact slot cannot both succeed', async () => {
      const [resA, resB] = await Promise.all([
        request('/bookings', {
          method: 'POST',
          headers: { Authorization: `Bearer ${driver1Token}` },
          body: JSON.stringify({
            chargerId: charger2Id,
            vehicleId: vehicle1Id,
            date: testDate,
            startTime: '10:00',
            endTime: '11:00'
          })
        }),
        request('/bookings', {
          method: 'POST',
          headers: { Authorization: `Bearer ${driver2Token}` },
          body: JSON.stringify({
            chargerId: charger2Id,
            vehicleId: vehicle2Id,
            date: testDate,
            startTime: '10:00',
            endTime: '11:00'
          })
        })
      ]);

      const successCount = [resA.status, resB.status].filter((s) => s === 201).length;
      if (successCount !== 1) {
        throw new Error(`Expected exactly one 201 success, got statuses: [${resA.status}, ${resB.status}]`);
      }
    });

    // ====================================================
    // TEST 33: Two overlapping intervals cannot both become confirmed
    // ====================================================
    await test('Two overlapping intervals cannot both become confirmed', async () => {
      // Charger 2 currently has 10:00 - 11:00 booked.
      // Attempt to book overlapping interval 10:30 - 11:30:
      const overlapRes = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger2Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '10:30',
          endTime: '11:30'
        })
      });

      if (overlapRes.status !== 409) {
        throw new Error(`Expected 409 Conflict for overlapping slot, got ${overlapRes.status}: ${JSON.stringify(overlapRes.data)}`);
      }
      if (!overlapRes.data.message?.includes('no longer available')) {
        throw new Error(`Unexpected overlap conflict message: ${overlapRes.data.message}`);
      }
    });

    // ====================================================
    // TEST 34: Non-overlapping bookings can succeed
    // ====================================================
    await test('Non-overlapping bookings can succeed', async () => {
      // Charger 2 has 10:00 - 11:00. Now book 14:00 - 15:00 on the same day:
      const nonOverlapRes = await request('/bookings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          chargerId: charger2Id,
          vehicleId: vehicle1Id,
          date: testDate,
          startTime: '14:00',
          endTime: '15:00'
        })
      });

      if (nonOverlapRes.status !== 201) {
        throw new Error(`Expected 201 for non-overlapping slot, got ${nonOverlapRes.status}: ${JSON.stringify(nonOverlapRes.data)}`);
      }
      if (nonOverlapRes.data.data.booking.status !== 'CONFIRMED') {
        throw new Error(`Expected CONFIRMED status, got ${nonOverlapRes.data.data.booking.status}`);
      }
    });

  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoServer) await mongoServer.stop();
  }

  console.log(`\n========================================`);
  console.log(`MODULE 7 TEST RESULTS: ${passed}/${total} PASSED`);
  console.log(`========================================\n`);

  if (passed !== total) {
    process.exit(1);
  }
  process.exit(0);
};

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
