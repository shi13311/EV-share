import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import http from 'http';
import app from '../src/app.js';
import { User, Charger, ChargerSchedule, AvailabilityException } from '../src/models/index.js';
import { acquireLock, releaseLock, isLocked } from '../src/services/lock.service.js';

let mongoServer;
let server;
let baseUrl;

const runTests = async () => {
  console.log('--- STARTING MODULE 6 TEST SUITE: AVAILABILITY & CHARGING SLOT MANAGEMENT ---');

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

  // Helper fetch wrapper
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
    // Setup Test Users
    // Host 1
    const host1Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host One',
        email: 'host1@example.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543210',
        role: 'host',
        chargerLocation: 'Connaught Place, New Delhi',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const host1Token = host1Res.data?.data?.token;
    const host1Id = host1Res.data?.data?.user?._id;

    // Host 2
    const host2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Two',
        email: 'host2@example.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543211',
        role: 'host',
        chargerLocation: 'Sector 62, Noida',
        availableConnectors: ['CCS2']
      })
    });
    const host2Token = host2Res.data?.data?.token;

    // Driver
    const driverRes = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Dan',
        email: 'driver@example.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876543212',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driverToken = driverRes.data?.data?.token;

    // Create a Charger owned by Host 1
    const chargerRes = await request('/host/chargers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${host1Token}` },
      body: JSON.stringify({
        title: 'Connaught Fast Hub',
        description: 'Prime central charging station',
        address: 'B-Block Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        postalCode: '110001',
        latitude: 28.6328,
        longitude: 77.2197,
        chargerType: 'DC_FAST',
        connectorType: 'CCS2',
        powerOutput: 60,
        pricing: { amount: 18, type: 'PER_KWH' }
      })
    });
    const chargerId = chargerRes.data.data.charger._id;

    // By default verificationStatus is PENDING. Let's make it APPROVED and ACTIVE in the DB for public inquiries
    await Charger.findByIdAndUpdate(chargerId, {
      verificationStatus: 'APPROVED',
      status: 'ACTIVE'
    });

    // Create a second Charger for Host 1 that remains UNLISTED
    const inactiveCharger = await Charger.create({
      host: host1Id,
      title: 'Inactive Private Station',
      address: 'Private Lane',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      location: { type: 'Point', coordinates: [77.21, 28.63] },
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 22,
      pricing: { amount: 12, type: 'PER_KWH', currency: 'INR' },
      status: 'UNLISTED',
      verificationStatus: 'APPROVED'
    });

    // ==========================================
    // TEST SECTION 1: HOST SCHEDULE CONFIGURATION
    // ==========================================

    await test('Host gets default weekly schedule when none yet saved', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${host1Token}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (!res.data.data.weeklySchedule.monday.enabled) throw new Error('Default Monday should be enabled');
      if (res.data.data.weeklySchedule.monday.windows[0].startTime !== '09:00') throw new Error('Default window start should be 09:00');
    });

    await test('Host updates weekly schedule with custom operational windows', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          timezone: 'Asia/Kolkata',
          weeklySchedule: {
            monday: { enabled: true, windows: [{ startTime: '08:00', endTime: '20:00' }] },
            tuesday: { enabled: true, windows: [{ startTime: '08:00', endTime: '20:00' }] },
            wednesday: { enabled: true, windows: [{ startTime: '08:00', endTime: '20:00' }] },
            thursday: { enabled: true, windows: [{ startTime: '08:00', endTime: '20:00' }] },
            friday: { enabled: true, windows: [{ startTime: '08:00', endTime: '22:00' }] },
            saturday: { enabled: false, windows: [] },
            sunday: { enabled: false, windows: [] }
          }
        })
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.weeklySchedule.saturday.enabled !== false) throw new Error('Saturday should be disabled');
      if (res.data.data.weeklySchedule.friday.windows[0].endTime !== '22:00') throw new Error('Friday endTime should be 22:00');
    });

    await test('Schedule rejects cross-midnight windows (startTime >= endTime)', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          weeklySchedule: {
            monday: { enabled: true, windows: [{ startTime: '22:00', endTime: '02:00' }] }
          }
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400 for cross-midnight window, got ${res.status}`);
    });

    await test('Schedule rejects overlapping windows on the same day', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          weeklySchedule: {
            monday: {
              enabled: true,
              windows: [
                { startTime: '09:00', endTime: '14:00' },
                { startTime: '13:00', endTime: '18:00' }
              ]
            }
          }
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400 for overlapping windows, got ${res.status}`);
    });

    await test('Schedule rejects invalid IANA timezone', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          timezone: 'Mars/Phobos'
        })
      });
      if (res.status !== 400) throw new Error(`Expected 400 for invalid timezone, got ${res.status}`);
    });

    await test('Driver cannot access host availability management endpoints', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden for driver, got ${res.status}`);
    });

    await test('Other Host cannot modify another host charger schedule', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${host2Token}` },
        body: JSON.stringify({ timezone: 'UTC' })
      });
      if (res.status !== 403) throw new Error(`Expected 403 Forbidden for another host, got ${res.status}`);
    });

    // ==========================================
    // TEST SECTION 2: DATE EXCEPTIONS & BLOCKS
    // ==========================================

    // Dynamic future dates for resilient automated testing
    const baseNow = new Date();
    const daysUntilMonday = ((1 - baseNow.getDay() + 7) % 7 || 7) + 7;
    const futureMonday = new Date(baseNow.getTime() + daysUntilMonday * 86400000);
    const futureSaturday = new Date(futureMonday.getTime() + 5 * 86400000);
    const futureSunday = new Date(futureMonday.getTime() + 6 * 86400000);
    const futureClosedDate = new Date(futureMonday.getTime() + 1 * 86400000);

    const toDateStr = (d) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const testMonday = toDateStr(futureMonday);
    const testSaturday = toDateStr(futureSaturday);
    const testSunday = toDateStr(futureSunday);
    const testClosedDate = toDateStr(futureClosedDate);

    await test('Host creates a CLOSED exception for a specific date', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability/exceptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          date: testClosedDate,
          type: 'CLOSED',
          reason: 'Station closed for routine electrical maintenance'
        })
      });
      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.type !== 'CLOSED') throw new Error('Exception type should be CLOSED');
      if (res.data.data.reason !== 'Station closed for routine electrical maintenance') throw new Error('Reason mismatch');
    });

    await test('Host creates an OPEN exception overriding a normally closed day', async () => {
      // testSaturday is Saturday (which we set to enabled: false earlier)
      const res = await request(`/host/chargers/${chargerId}/availability/exceptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          date: testSaturday,
          type: 'OPEN',
          windows: [{ startTime: '10:00', endTime: '16:00' }],
          reason: 'Special holiday weekend opening'
        })
      });
      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.windows.length !== 1) throw new Error('Expected 1 window');
    });

    let closedExceptionId;
    await test('Host lists all date exceptions for their charger', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability/exceptions`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${host1Token}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.length < 2) throw new Error(`Expected at least 2 exceptions, got ${res.data.data.length}`);
      const found = res.data.data.find((e) => e.date === testClosedDate);
      if (!found) throw new Error(`${testClosedDate} exception missing`);
      closedExceptionId = found._id;
    });

    await test('Host deletes a date exception', async () => {
      const res = await request(`/host/chargers/${chargerId}/availability/exceptions/${closedExceptionId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${host1Token}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);

      // Verify deletion in list
      const checkRes = await request(`/host/chargers/${chargerId}/availability/exceptions`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${host1Token}` }
      });
      if (checkRes.data.data.find((e) => e._id === closedExceptionId)) {
        throw new Error('Deleted exception still exists in listing');
      }
    });

    // Re-create the testClosedDate CLOSED exception for public inquiry tests
    await request(`/host/chargers/${chargerId}/availability/exceptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${host1Token}` },
      body: JSON.stringify({
        date: testClosedDate,
        type: 'CLOSED',
        reason: 'Maintenance Day'
      })
    });

    // ==========================================
    // TEST SECTION 3: PUBLIC DRIVER AVAILABILITY
    // ==========================================

    await test('Driver availability query requires date in YYYY-MM-DD format', async () => {
      const res = await request(`/chargers/${chargerId}/availability`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 400) throw new Error(`Expected 400 for missing date, got ${res.status}`);

      const resBadDate = await request(`/chargers/${chargerId}/availability?date=01-11-2026`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (resBadDate.status !== 400) throw new Error(`Expected 400 for bad date format, got ${resBadDate.status}`);
    });

    await test('Driver availability blocked for inactive charger', async () => {
      const res = await request(`/chargers/${inactiveCharger._id}/availability?date=${testMonday}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 403) throw new Error(`Expected 403 for inactive charger, got ${res.status}`);
    });

    await test('Calculates correct 60-minute slots on a standard operational day', async () => {
      // testMonday is a Monday (08:00 to 20:00 configured)
      const res = await request(`/chargers/${chargerId}/availability?date=${testMonday}&duration=60`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      if (res.data.data.available !== true) throw new Error('Expected charger to be available');
      if (res.data.data.dayOfWeek !== 'monday') throw new Error(`Expected monday, got ${res.data.data.dayOfWeek}`);
      // From 08:00 to 20:00 (12 hours = 720 mins) with 30-min steps, last 60m slot starts at 19:00: (720-60)/30 + 1 = 23 slots
      const slots = res.data.data.slots;
      if (slots.length !== 23) throw new Error(`Expected 23 slots, got ${slots.length}`);
      if (slots[0].startTime !== '08:00' || slots[0].endTime !== '09:00') throw new Error('First slot should be 08:00 - 09:00');
      if (slots[slots.length - 1].startTime !== '19:00' || slots[slots.length - 1].endTime !== '20:00') {
        throw new Error('Last slot should be 19:00 - 20:00');
      }
    });

    await test('Calculates correct 120-minute slots with custom duration', async () => {
      const res = await request(`/chargers/${chargerId}/availability?date=${testMonday}&duration=120`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      const slots = res.data.data.slots;
      if (slots[0].startTime !== '08:00' || slots[0].endTime !== '10:00') throw new Error('First slot should be 08:00 - 10:00');
      if (slots[slots.length - 1].endTime !== '20:00') throw new Error('Last slot endTime should be 20:00');
    });

    await test('Returns available: false with 0 slots on a CLOSED exception date', async () => {
      const res = await request(`/chargers/${chargerId}/availability?date=${testClosedDate}&duration=60`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.available !== false) throw new Error('Should not be available on CLOSED exception');
      if (res.data.data.slots.length !== 0) throw new Error('Should have 0 slots on CLOSED exception');
      if (!res.data.data.isException) throw new Error('isException should be true');
      if (res.data.data.exceptionType !== 'CLOSED') throw new Error('exceptionType should be CLOSED');
    });

    await test('Returns slots from OPEN exception overriding normally disabled Saturday', async () => {
      // testSaturday has an OPEN exception 10:00 - 16:00
      const res = await request(`/chargers/${chargerId}/availability?date=${testSaturday}&duration=60`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.available !== true) throw new Error('Should be available on OPEN exception');
      if (res.data.data.slots.length === 0) throw new Error('Should have slots generated for OPEN exception');
      if (res.data.data.slots[0].startTime !== '10:00') throw new Error('First slot should start at 10:00');
    });

    await test('Returns available: false on regularly disabled day without exception', async () => {
      // testSunday is Sunday (no exception, weekly schedule has enabled: false)
      const res = await request(`/chargers/${chargerId}/availability?date=${testSunday}&duration=60`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.available !== false) throw new Error('Should not be available on disabled Sunday');
      if (res.data.data.slots.length !== 0) throw new Error('Should have 0 slots on disabled Sunday');
    });

    await test('Returns available: false for past dates', async () => {
      const res = await request(`/chargers/${chargerId}/availability?date=2020-01-01&duration=60`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${driverToken}` }
      });
      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
      if (res.data.data.available !== false) throw new Error('Past date should not be available');
      if (res.data.data.slots.length !== 0) throw new Error('Past date should have 0 slots');
    });

    // ==========================================
    // TEST SECTION 4: REDIS DISTRIBUTED LOCKING
    // ==========================================

    await test('acquireLock successfully acquires a lock and returns a unique token', async () => {
      const lockKey = `lock:charger:${chargerId}:${testMonday}:0900`;
      const token = await acquireLock(lockKey, 5);
      if (!token) throw new Error('acquireLock failed to return token');
      const locked = await isLocked(lockKey);
      if (!locked) throw new Error('isLocked returned false for held lock');

      // Attempting to acquire again on the same key should fail
      const secondAttempt = await acquireLock(lockKey, 5);
      if (secondAttempt !== null) throw new Error('Second acquireLock attempt should return null');

      // Release lock with wrong token should fail
      const wrongRelease = await releaseLock(lockKey, 'invalid-token-123');
      if (wrongRelease !== false) throw new Error('releaseLock with wrong token should return false');

      // Release lock with correct token should succeed
      const correctRelease = await releaseLock(lockKey, token);
      if (correctRelease !== true) throw new Error('releaseLock with valid token should return true');

      // Now lock can be acquired again
      const thirdAttempt = await acquireLock(lockKey, 5);
      if (!thirdAttempt) throw new Error('Failed to re-acquire released lock');
      await releaseLock(lockKey, thirdAttempt);
    });
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoServer) await mongoServer.stop();
  }

  console.log(`\n========================================`);
  console.log(`MODULE 6 TEST RESULTS: ${passed}/${total} PASSED`);
  console.log(`========================================\n`);

  if (passed !== total) {
    process.exit(1);
  }
  process.exit(0);
};

runTests().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
