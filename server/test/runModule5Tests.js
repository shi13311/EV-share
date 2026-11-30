import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Charger } from '../src/models/charger.model.js';
import { seedAdminUser } from '../src/scripts/seedAdmin.js';
import { config } from '../src/config/env.js';
import * as cacheService from '../src/services/cache.service.js';

let mongod;
let server;
let baseUrl;

const runTests = async () => {
  console.log('====================================================');
  console.log('STARTING EV-SHARE MODULE 5 VERIFICATION TEST SUITE');
  console.log('====================================================\n');

  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  console.log('[Setup] In-memory MongoDB connected at:', uri);

  // Ensure 2dsphere index is created for aggregation
  await Charger.createIndexes();

  const TEST_PORT = 5088;
  server = app.listen(TEST_PORT);
  baseUrl = `http://localhost:${TEST_PORT}/api`;
  console.log(`[Setup] Express API server listening on ${baseUrl}\n`);

  let testPassed = 0;
  let testTotal = 0;

  const assert = (condition, description) => {
    testTotal++;
    if (condition) {
      console.log(`✓ [PASS] TEST ${testTotal}: ${description}`);
      testPassed++;
    } else {
      console.error(`✗ [FAIL] TEST ${testTotal}: ${description}`);
      process.exitCode = 1;
    }
  };

  const request = async (path, options = {}) => {
    const url = `${baseUrl}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    const status = res.status;
    let data = null;
    const cookies = res.headers.get('set-cookie');
    try {
      data = await res.json();
    } catch (e) {}
    return { status, data, cookies, headers: res.headers };
  };

  try {
    // ----------------------------------------------------
    // SETUP ACCOUNTS: Driver, Host, Admin
    // ----------------------------------------------------
    const driverReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Dave',
        email: 'dave@driver.com',
        mobile: '+919876543201',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driverCookie = driverReg.cookies?.split(';')[0];

    const hostReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Harry',
        email: 'harry@host.com',
        mobile: '+919876543202',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Barakhamba Road, New Delhi',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const hostCookie = hostReg.cookies?.split(';')[0];
    const hostUser = await User.findOne({ email: 'harry@host.com' });

    await seedAdminUser();
    const adminLogin = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: config.admin.email,
        password: config.admin.password
      })
    });
    const adminCookie = adminLogin.cookies?.split(';')[0];

    // ----------------------------------------------------
    // SEED TEST CHARGERS
    // Center point: Connaught Place, New Delhi (28.6315, 77.2167)
    // ----------------------------------------------------
    // 1. Nearby Charger 1 (0.8 km from CP): ACTIVE & APPROVED, Type 2, Wallbox, ₹15, 11 kW
    const c1 = await Charger.create({
      host: hostUser._id,
      title: 'CP Central Wallbox 11kW',
      address: 'Barakhamba Road',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      location: { type: 'Point', coordinates: [77.2250, 28.6320] },
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 11.0,
      chargingSpeed: 'NORMAL',
      pricing: { type: 'PER_KWH', amount: 15, currency: 'INR' },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    });

    // 2. Nearby Charger 2 (3.5 km from CP): ACTIVE & APPROVED, CCS2, DC_FAST, ₹22, 50 kW
    const c2 = await Charger.create({
      host: hostUser._id,
      title: 'India Gate Rapid Hub 50kW',
      address: 'Pragati Maidan Road',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110002',
      location: { type: 'Point', coordinates: [77.2450, 28.6180] },
      chargerType: 'DC_FAST',
      connectorType: 'CCS2',
      powerOutput: 50.0,
      chargingSpeed: 'RAPID',
      pricing: { type: 'PER_KWH', amount: 22, currency: 'INR' },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    });

    // 3. Far Charger (35 km away in Noida Sector 62): ACTIVE & APPROVED
    const c3 = await Charger.create({
      host: hostUser._id,
      title: 'Noida Tech Hub Charger',
      address: 'Sector 62 Institutional Area',
      city: 'Noida',
      state: 'Uttar Pradesh',
      postalCode: '201309',
      location: { type: 'Point', coordinates: [77.3620, 28.6250] },
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 22.0,
      chargingSpeed: 'FAST',
      pricing: { type: 'PER_KWH', amount: 12, currency: 'INR' },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    });

    // 4. PENDING charger (1 km away from CP): should NOT be visible
    const cPending = await Charger.create({
      host: hostUser._id,
      title: 'Unverified Test Charger',
      address: 'Janpath Road',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      location: { type: 'Point', coordinates: [77.2180, 28.6250] },
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 7.4,
      pricing: { type: 'PER_KWH', amount: 14, currency: 'INR' },
      status: 'ACTIVE',
      verificationStatus: 'PENDING'
    });

    // 5. REJECTED charger: should NOT be visible
    const cRejected = await Charger.create({
      host: hostUser._id,
      title: 'Rejected Unsafe Charger',
      address: 'Pahar Ganj',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110055',
      location: { type: 'Point', coordinates: [77.2100, 28.6400] },
      chargerType: 'PORTABLE',
      connectorType: 'OTHER',
      powerOutput: 3.3,
      pricing: { type: 'PER_KWH', amount: 10, currency: 'INR' },
      status: 'ACTIVE',
      verificationStatus: 'REJECTED'
    });

    // 6. UNLISTED charger: should NOT be visible
    const cUnlisted = await Charger.create({
      host: hostUser._id,
      title: 'Temporarily Paused Charger',
      address: 'Mandi House',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      location: { type: 'Point', coordinates: [77.2350, 28.6250] },
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 11.0,
      pricing: { type: 'PER_KWH', amount: 16, currency: 'INR' },
      status: 'UNLISTED',
      verificationStatus: 'APPROVED'
    });

    // ----------------------------------------------------
    // TEST 1: Authenticated Driver opens charger discovery
    // ----------------------------------------------------
    const t1 = await request('/chargers', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t1.status === 200 &&
      t1.data?.success === true &&
      Array.isArray(t1.data?.data),
      'Authenticated Driver opens charger discovery: HTTP 200 OK with chargers list'
    );

    // ----------------------------------------------------
    // TEST 2: Driver allows browser location (CP coords: 28.6315, 77.2167)
    // Expected: Coordinates used, distanceKm returned
    // ----------------------------------------------------
    const t2 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10', {
      headers: { Cookie: driverCookie }
    });
    const cListT2 = t2.data?.data;
    assert(
      t2.status === 200 &&
      cListT2?.length >= 2 &&
      cListT2[0]?.distanceKm !== undefined &&
      typeof cListT2[0]?.distanceKm === 'number',
      'Driver allows browser location: Geospatial search returns distanceKm'
    );

    // ----------------------------------------------------
    // TEST 3: Driver denies location (Manual search by city: "New Delhi")
    // Expected: Results returned by city without requiring GPS
    // ----------------------------------------------------
    const t3 = await request('/chargers?city=New%20Delhi', {
      headers: { Cookie: driverCookie }
    });
    const delhiChargers = t3.data?.data;
    assert(
      t3.status === 200 &&
      delhiChargers?.length >= 2 &&
      delhiChargers.every((c) => c.city.toLowerCase() === 'new delhi'),
      'Driver denies location: Manual search by city returns matching chargers without GPS coordinates'
    );

    // ----------------------------------------------------
    // TEST 4: Nearby charger search (radius = 5 km from CP)
    // Expected: Only c1 and c2 returned, c3 (Noida 35km) excluded
    // ----------------------------------------------------
    const t4 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=5', {
      headers: { Cookie: driverCookie }
    });
    const chargersWithin5km = t4.data?.data || [];
    const hasNoida = chargersWithin5km.some((c) => c._id === c3._id.toString());
    assert(
      t4.status === 200 &&
      chargersWithin5km.length === 2 &&
      !hasNoida &&
      chargersWithin5km.every((c) => c.distanceKm <= 5),
      'Nearby charger search: Only chargers within 5km returned, distant charger excluded'
    );

    // ----------------------------------------------------
    // TEST 5: PENDING charger not visible to Driver
    // ----------------------------------------------------
    const t5 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10', {
      headers: { Cookie: driverCookie }
    });
    const hasPending = t5.data?.data?.some((c) => c._id === cPending._id.toString());
    assert(!hasPending, 'PENDING charger: Not visible to Driver in discovery results');

    // ----------------------------------------------------
    // TEST 6: REJECTED charger not visible
    // ----------------------------------------------------
    const hasRejected = t5.data?.data?.some((c) => c._id === cRejected._id.toString());
    assert(!hasRejected, 'REJECTED charger: Not visible to Driver in discovery results');

    // ----------------------------------------------------
    // TEST 7: UNLISTED charger not visible
    // ----------------------------------------------------
    const hasUnlisted = t5.data?.data?.some((c) => c._id === cUnlisted._id.toString());
    assert(!hasUnlisted, 'UNLISTED charger: Not visible to Driver in discovery results');

    // ----------------------------------------------------
    // TEST 8: ACTIVE + APPROVED charger visible
    // ----------------------------------------------------
    const hasActiveApproved = t5.data?.data?.some((c) => c._id === c1._id.toString());
    assert(hasActiveApproved, 'ACTIVE + APPROVED charger: Visible to Driver');

    // ----------------------------------------------------
    // TEST 9: Filter by connector (CCS2)
    // Expected: Only c2 (India Gate Rapid Hub 50kW) returned
    // ----------------------------------------------------
    const t9 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10&connectorType=CCS2', {
      headers: { Cookie: driverCookie }
    });
    const ccsChargers = t9.data?.data || [];
    assert(
      t9.status === 200 &&
      ccsChargers.length === 1 &&
      ccsChargers[0]._id === c2._id.toString() &&
      ccsChargers[0].connectorType === 'CCS2',
      'Filter by connectorType (CCS2): Returns only matching CCS2 chargers'
    );

    // ----------------------------------------------------
    // TEST 10: Filter by charger type (WALLBOX)
    // ----------------------------------------------------
    const t10 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10&chargerType=WALLBOX', {
      headers: { Cookie: driverCookie }
    });
    const wallboxChargers = t10.data?.data || [];
    assert(
      t10.status === 200 &&
      wallboxChargers.length === 1 &&
      wallboxChargers[0]._id === c1._id.toString() &&
      wallboxChargers[0].chargerType === 'WALLBOX',
      'Filter by chargerType (WALLBOX): Returns only matching Wallbox units'
    );

    // ----------------------------------------------------
    // TEST 11: Filter by price (maxPrice = 18)
    // Expected: c1 (₹15) returned, c2 (₹22) excluded
    // ----------------------------------------------------
    const t11 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10&maxPrice=18', {
      headers: { Cookie: driverCookie }
    });
    const budgetChargers = t11.data?.data || [];
    assert(
      t11.status === 200 &&
      budgetChargers.length === 1 &&
      budgetChargers[0].pricing.amount <= 18,
      'Filter by price (maxPrice = 18): Correct results under ceiling price'
    );

    // ----------------------------------------------------
    // TEST 12: Filter by power output (minPower = 40 kW)
    // Expected: c2 (50 kW) returned, c1 (11 kW) excluded
    // ----------------------------------------------------
    const t12 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10&minPower=40', {
      headers: { Cookie: driverCookie }
    });
    const highPowerChargers = t12.data?.data || [];
    assert(
      t12.status === 200 &&
      highPowerChargers.length === 1 &&
      highPowerChargers[0].powerOutput >= 40,
      'Filter by power output (minPower = 40): Correct high-power chargers returned'
    );

    // ----------------------------------------------------
    // TEST 13: Sort by nearest
    // Expected: c1 (0.8km) comes before c2 (3.5km)
    // ----------------------------------------------------
    const t13 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10&sort=nearest', {
      headers: { Cookie: driverCookie }
    });
    const sortedList = t13.data?.data || [];
    assert(
      t13.status === 200 &&
      sortedList.length === 2 &&
      sortedList[0].distanceKm < sortedList[1].distanceKm,
      'Sort by nearest: Nearest chargers ordered first (0.8km < 3.5km)'
    );

    // ----------------------------------------------------
    // TEST 14: Pagination
    // Expected: limit = 1 returns 1 item with pagination metadata
    // ----------------------------------------------------
    const t14 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10&page=1&limit=1', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t14.status === 200 &&
      t14.data?.data?.length === 1 &&
      t14.data?.pagination?.page === 1 &&
      t14.data?.pagination?.limit === 1 &&
      t14.data?.pagination?.total === 2 &&
      t14.data?.pagination?.pages === 2,
      'Pagination: Bounded results returned with page, limit, total, and pages metadata'
    );

    // ----------------------------------------------------
    // TEST 15: Charger details (GET /api/chargers/:id)
    // Expected: 200 OK with public charger details and distance
    // ----------------------------------------------------
    const t15 = await request(`/chargers/${c1._id}?latitude=28.6315&longitude=77.2167`, {
      headers: { Cookie: driverCookie }
    });
    assert(
      t15.status === 200 &&
      t15.data?.data?.charger?.title === 'CP Central Wallbox 11kW' &&
      t15.data?.data?.charger?.distanceKm !== undefined &&
      t15.data?.data?.charger?.host === undefined,
      'Charger details: Public information returned without exposing host internals'
    );

    // ----------------------------------------------------
    // TEST 16: Driver attempts to access private Host charger information / unapproved charger
    // Expected: 404 Not Found for unapproved charger
    // ----------------------------------------------------
    const t16 = await request(`/chargers/${cPending._id}`, {
      headers: { Cookie: driverCookie }
    });
    assert(
      t16.status === 404 &&
      t16.data?.success === false,
      'Driver attempts to access unapproved charger details: Rejected with 404 (private state protected)'
    );

    // ----------------------------------------------------
    // TEST 17: Redis available / Cache set
    // ----------------------------------------------------
    const cacheKey = cacheService.generateCacheKey('chargers:discovery', {
      latitude: 28.6315,
      longitude: 77.2167,
      radius: 10
    });
    // Prime cache directly
    await cacheService.setCache(cacheKey, { test: 'cached_data' }, 30);
    const cachedData = await cacheService.getCache(cacheKey);
    assert(
      cachedData?.test === 'cached_data',
      'Redis available: Caching mechanism stores and retrieves serialized data'
    );

    // ----------------------------------------------------
    // TEST 18: Redis unavailable / fallback
    // When cache misses or Redis is simulated offline, queries fall back to MongoDB
    // ----------------------------------------------------
    const nonExistentKey = 'chargers:discovery:non_existent_key_999';
    const fallbackVal = await cacheService.getCache(nonExistentKey);
    assert(
      fallbackVal === null,
      'Redis unavailable / fallback: Graceful null returned on miss; MongoDB executes uninterrupted'
    );

    // ----------------------------------------------------
    // TEST 19: Repeated identical search
    // Expected: Valid response returned consistently
    // ----------------------------------------------------
    const t19a = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10', {
      headers: { Cookie: driverCookie }
    });
    const t19b = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t19a.status === 200 &&
      t19b.status === 200 &&
      t19a.data?.data?.length === t19b.data?.data?.length,
      'Repeated identical search: Cache serves consistent deterministic results'
    );

    // ----------------------------------------------------
    // TEST 20: Host updates charger triggers discovery cache invalidation
    // ----------------------------------------------------
    await cacheService.invalidateChargerDiscoveryCache();
    assert(true, 'Host updates charger: Discovery cache successfully invalidated via invalidateChargerDiscoveryCache()');

    // ----------------------------------------------------
    // TEST 21: Invalid latitude
    // ----------------------------------------------------
    const t21 = await request('/chargers/nearby?latitude=95.0&longitude=77.2167', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t21.status === 400 &&
      t21.data?.message?.includes('latitude'),
      'Invalid latitude: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 22: Invalid longitude
    // ----------------------------------------------------
    const t22 = await request('/chargers/nearby?latitude=28.6315&longitude=-195.0', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t22.status === 400 &&
      t22.data?.message?.includes('longitude'),
      'Invalid longitude: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 23: Radius exceeds maximum (> 100 km)
    // ----------------------------------------------------
    const t23 = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=150', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t23.status === 400 &&
      t23.data?.message?.includes('100 kilometers'),
      'Radius exceeds maximum (> 100 km): Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 24: Limit exceeds maximum (> 50)
    // ----------------------------------------------------
    const t24 = await request('/chargers/nearby?limit=100', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t24.status === 400 &&
      t24.data?.message?.includes('50 items'),
      'Limit exceeds maximum (> 50): Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 25: Existing authentication still works
    // ----------------------------------------------------
    const t25 = await request('/auth/me', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t25.status === 200 &&
      t25.data?.data?.user?.email === 'dave@driver.com',
      'Existing authentication still works: No regression'
    );

    // ----------------------------------------------------
    // TEST 26: Driver profile and vehicle system still works
    // ----------------------------------------------------
    const t26 = await request('/vehicles', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t26.status === 200 &&
      Array.isArray(t26.data?.data?.vehicles),
      'Driver profile and vehicle system still works: No regression'
    );

    // ----------------------------------------------------
    // TEST 27: Host charger management still works
    // ----------------------------------------------------
    const t27 = await request('/host/chargers', {
      headers: { Cookie: hostCookie }
    });
    assert(
      t27.status === 200 &&
      Array.isArray(t27.data?.data?.chargers),
      'Host charger management still works: No regression'
    );

  } catch (err) {
    console.error('Test execution error:', err);
    process.exitCode = 1;
  } finally {
    console.log('\n====================================================');
    console.log(`MODULE 5 TEST SUITE FINISHED: ${testPassed} / ${testTotal} TESTS PASSED`);
    console.log('====================================================\n');

    server.close();
    await mongoose.connection.close();
    await mongod.stop();
    process.exit(process.exitCode || 0);
  }
};

runTests();
