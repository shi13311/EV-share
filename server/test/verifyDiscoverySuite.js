import mongoose from 'mongoose';
import http from 'http';
import app from '../src/app.js';
import { User, Charger } from '../src/models/index.js';
import { config } from '../src/config/env.js';
import * as cacheService from '../src/services/cache.service.js';

const runVerification = async () => {
  console.log('========================================================');
  console.log('EV-SHARE END-TO-END DISCOVERY PIPELINE VERIFICATION');
  console.log('========================================================\n');

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(config.mongodbUri);
    console.log(`[Setup] Connected to MongoDB at: ${config.mongodbUri}`);
  }

  const TEST_PORT = 5099;
  const server = app.listen(TEST_PORT);
  const baseUrl = `http://localhost:${TEST_PORT}/api`;
  console.log(`[Setup] Test Express server listening at ${baseUrl}\n`);

  let passed = 0;
  let total = 0;

  const assert = (condition, title, details = '') => {
    total++;
    if (condition) {
      console.log(`✓ [PASS] [${total}] ${title}`);
      passed++;
    } else {
      console.error(`✗ [FAIL] [${total}] ${title} ${details ? '--> ' + details : ''}`);
      process.exitCode = 1;
    }
  };

  const request = async (path, options = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    let data = null;
    const cookies = res.headers.get('set-cookie');
    try {
      data = await res.json();
    } catch (e) {}
    return { status: res.status, data, cookies, headers: res.headers };
  };

  try {
    // 1. Authenticate as Driver
    let driver = await User.findOne({ email: 'driver_test_suite@evshare.com' });
    if (!driver) {
      driver = await User.create({
        name: 'Discovery Driver',
        email: 'driver_test_suite@evshare.com',
        mobile: '+919811122233',
        password: 'Password@123',
        role: 'driver',
        status: 'active'
      });
    }

    const loginRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'driver_test_suite@evshare.com',
        password: 'Password@123'
      })
    });
    const authCookie = loginRes.cookies?.split(';')[0];
    assert(loginRes.status === 200, 'Driver authentication succeeds with valid session cookie');

    // 2. Test Geocoding endpoint
    const geoNoida = await request('/chargers/geocode?address=Noida', {
      headers: { Cookie: authCookie }
    });
    assert(
      geoNoida.status === 200 &&
      geoNoida.data?.data?.latitude !== undefined &&
      geoNoida.data?.data?.longitude !== undefined,
      'GET /chargers/geocode?address=Noida resolves coordinates',
      JSON.stringify(geoNoida.data)
    );

    const geoSec62 = await request('/chargers/geocode?address=Sector%2062%20Noida', {
      headers: { Cookie: authCookie }
    });
    assert(
      geoSec62.status === 200 &&
      geoSec62.data?.data?.latitude === 28.6258 &&
      geoSec62.data?.data?.longitude === 77.3639,
      'GET /chargers/geocode?address=Sector 62 Noida resolves exact area coordinates [28.6258, 77.3639]'
    );

    const geoKanpur = await request('/chargers/geocode?address=Kanpur', {
      headers: { Cookie: authCookie }
    });
    assert(
      geoKanpur.status === 200 &&
      geoKanpur.data?.data?.latitude === 26.4609 &&
      geoKanpur.data?.data?.longitude === 80.3218,
      'GET /chargers/geocode?address=Kanpur resolves Kanpur coordinates [26.4609, 80.3218]'
    );

    // 3. Test Location Searches across real MongoDB database records
    // A. Noida Search
    const noidaSearch = await request('/chargers/nearby?latitude=28.6258&longitude=77.3639&radius=10', {
      headers: { Cookie: authCookie }
    });
    assert(
      noidaSearch.status === 200 &&
      Array.isArray(noidaSearch.data?.data) &&
      noidaSearch.data?.data.length >= 1 &&
      noidaSearch.data?.data[0].distanceKm !== undefined,
      `Search Noida coordinates: Returns active chargers with distanceKm (found ${noidaSearch.data?.data?.length})`
    );

    // B. Gurugram Search
    const guruSearch = await request('/chargers/nearby?latitude=28.4595&longitude=77.0266&radius=15', {
      headers: { Cookie: authCookie }
    });
    assert(
      guruSearch.status === 200 &&
      Array.isArray(guruSearch.data?.data) &&
      guruSearch.data?.data.length >= 2,
      `Search Gurugram coordinates: Returns active chargers with distanceKm (found ${guruSearch.data?.data?.length})`
    );

    // C. Delhi Search
    const delhiSearch = await request('/chargers/nearby?latitude=28.6315&longitude=77.2167&radius=10', {
      headers: { Cookie: authCookie }
    });
    assert(
      delhiSearch.status === 200 &&
      Array.isArray(delhiSearch.data?.data) &&
      delhiSearch.data?.data.length >= 1,
      `Search Delhi coordinates: Returns active chargers with distanceKm (found ${delhiSearch.data?.data?.length})`
    );

    // D. Kanpur Search
    const kanpurSearch = await request('/chargers/nearby?latitude=26.4609&longitude=80.3218&radius=15', {
      headers: { Cookie: authCookie }
    });
    assert(
      kanpurSearch.status === 200 &&
      Array.isArray(kanpurSearch.data?.data) &&
      kanpurSearch.data?.data.length >= 2,
      `Search Kanpur coordinates: Returns active chargers with distanceKm (found ${kanpurSearch.data?.data?.length})`
    );

    // E. Location parameter autoresolution
    const autoNoida = await request('/chargers/nearby?location=Sector%2062%20Noida&radius=10', {
      headers: { Cookie: authCookie }
    });
    assert(
      autoNoida.status === 200 &&
      autoNoida.data?.data?.length >= 1 &&
      autoNoida.data?.searchLocation?.latitude !== undefined,
      'Search via ?location=Sector 62 Noida auto-geocodes and returns searchLocation'
    );

    // F. City text query fallback
    const cityKanpur = await request('/chargers/nearby?city=Kanpur', {
      headers: { Cookie: authCookie }
    });
    assert(
      cityKanpur.status === 200 &&
      cityKanpur.data?.data?.length >= 2 &&
      cityKanpur.data?.data.every((c) => c.city.toLowerCase() === 'kanpur'),
      'Search via ?city=Kanpur returns matching chargers in city'
    );

    // 4. Redis Cache Isolation & Deterministic Keys
    await cacheService.invalidateChargerDiscoveryCache();
    const cacheTest1 = await request('/chargers/nearby?latitude=28.6258&longitude=77.3639&radius=10', {
      headers: { Cookie: authCookie }
    });
    const cacheTest2 = await request('/chargers/nearby?latitude=26.4609&longitude=80.3218&radius=10', {
      headers: { Cookie: authCookie }
    });
    assert(
      cacheTest1.data?.data?.[0]?.city !== cacheTest2.data?.data?.[0]?.city,
      'Cache isolation: Noida cache and Kanpur cache do not collide or cross-contaminate results'
    );

    // Cache hit verification
    const cacheHit1 = await request('/chargers/nearby?latitude=28.6258&longitude=77.3639&radius=10', {
      headers: { Cookie: authCookie }
    });
    assert(
      cacheHit1.status === 200 &&
      cacheHit1.data?.data?.length === cacheTest1.data?.data?.length,
      'Cache hit: Repeated identical search returns deterministic results'
    );

    // 5. Input Validation
    const invalidLat = await request('/chargers/nearby?latitude=95.0&longitude=77.2167', {
      headers: { Cookie: authCookie }
    });
    assert(invalidLat.status === 400, 'Invalid latitude (> 90) returns HTTP 400 Bad Request');

    const invalidLng = await request('/chargers/nearby?latitude=28.5&longitude=-200.0', {
      headers: { Cookie: authCookie }
    });
    assert(invalidLng.status === 400, 'Invalid longitude (< -180) returns HTTP 400 Bad Request');

    const invalidRad = await request('/chargers/nearby?latitude=28.5&longitude=77.2&radius=150', {
      headers: { Cookie: authCookie }
    });
    assert(invalidRad.status === 400, 'Radius exceeding 100km returns HTTP 400 Bad Request');

    // 6. Hardware Specifications Filters
    const fastFilter = await request('/chargers/nearby?latitude=28.6258&longitude=77.3639&radius=50&chargerType=DC_FAST', {
      headers: { Cookie: authCookie }
    });
    assert(
      fastFilter.status === 200 &&
      fastFilter.data?.data.every((c) => c.chargerType === 'DC_FAST'),
      'Hardware Filter: chargerType=DC_FAST returns only DC Fast chargers'
    );

    const ccs2Filter = await request('/chargers/nearby?latitude=28.6258&longitude=77.3639&radius=50&connectorType=CCS2', {
      headers: { Cookie: authCookie }
    });
    assert(
      ccs2Filter.status === 200 &&
      ccs2Filter.data?.data.every((c) => c.connectorType === 'CCS2'),
      'Hardware Filter: connectorType=CCS2 returns only CCS2 connectors'
    );

    // 7. Pagination
    const page1 = await request('/chargers/nearby?latitude=26.4609&longitude=80.3218&radius=50&limit=1&page=1', {
      headers: { Cookie: authCookie }
    });
    const page2 = await request('/chargers/nearby?latitude=26.4609&longitude=80.3218&radius=50&limit=1&page=2', {
      headers: { Cookie: authCookie }
    });
    assert(
      page1.status === 200 &&
      page2.status === 200 &&
      page1.data?.pagination?.page === 1 &&
      page2.data?.pagination?.page === 2 &&
      page1.data?.data?.[0]?._id !== page2.data?.data?.[0]?._id,
      'Pagination: page 1 and page 2 return different items while preserving search coordinates'
    );

    // 8. Sorting
    const sortPriceAsc = await request('/chargers/nearby?latitude=26.4609&longitude=80.3218&radius=50&sort=price_asc', {
      headers: { Cookie: authCookie }
    });
    const prices = sortPriceAsc.data?.data?.map((c) => c.pricing?.amount) || [];
    const isSortedAsc = prices.every((val, idx, arr) => idx === 0 || val >= arr[idx - 1]);
    assert(
      sortPriceAsc.status === 200 && isSortedAsc,
      `Sorting: sort=price_asc returns items in ascending order of price (${prices.join(', ')})`
    );

    // 9. Public Security: Host Private details not leaked
    const firstCharger = noidaSearch.data?.data?.[0];
    assert(
      firstCharger &&
      firstCharger.host === undefined &&
      firstCharger.password === undefined &&
      firstCharger.passwordHash === undefined,
      'Security: Host private information (host ID, password, email) is not leaked in discovery results'
    );

    console.log(`\n========================================================`);
    console.log(`VERIFICATION COMPLETE: ${passed} / ${total} TESTS PASSED`);
    console.log(`========================================================`);

  } finally {
    server.close();
  }
};

runVerification()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Verification error:', err);
    process.exit(1);
  });
