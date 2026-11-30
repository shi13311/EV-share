import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Charger } from '../src/models/charger.model.js';
import { seedAdminUser } from '../src/scripts/seedAdmin.js';
import { config } from '../src/config/env.js';

let mongod;
let server;
let baseUrl;

const runTests = async () => {
  console.log('====================================================');
  console.log('STARTING EV-SHARE MODULE 4 VERIFICATION TEST SUITE');
  console.log('====================================================\n');

  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  console.log('[Setup] In-memory MongoDB connected at:', uri);

  const TEST_PORT = 5077;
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
    // SETUP ACCOUNTS: Host A, Host B, Driver, Admin
    // ----------------------------------------------------
    const hostAReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Alice',
        email: 'alice@host.com',
        mobile: '+919876543210',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Sector 18, Gurugram',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const hostACookie = hostAReg.cookies?.split(';')[0];

    const hostBReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Bob',
        email: 'bob@host.com',
        mobile: '+919876543211',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'DLF Phase 2, Gurugram',
        availableConnectors: ['TYPE_2', 'CHAdeMO']
      })
    });
    const hostBCookie = hostBReg.cookies?.split(';')[0];

    const driverReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Dan',
        email: 'dan@driver.com',
        mobile: '+919876543212',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driverCookie = driverReg.cookies?.split(';')[0];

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
    // TEST 1: Host views own profile
    // ----------------------------------------------------
    const t1 = await request('/host/profile', {
      headers: { Cookie: hostACookie }
    });
    assert(
      t1.status === 200 &&
      t1.data?.success === true &&
      t1.data?.data?.user?.email === 'alice@host.com' &&
      t1.data?.data?.user?.role === 'host',
      'Host views own profile: HTTP 200 with Host profile details'
    );

    // ----------------------------------------------------
    // TEST 2: Host updates own profile
    // ----------------------------------------------------
    const t2 = await request('/host/profile', {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        name: 'Alice Host Prime',
        mobile: '+919876543299'
      })
    });
    assert(
      t2.status === 200 &&
      t2.data?.success === true &&
      t2.data?.data?.user?.name === 'Alice Host Prime' &&
      t2.data?.data?.user?.mobile === '+919876543299',
      'Host updates own profile: Name and mobile successfully updated'
    );

    // ----------------------------------------------------
    // TEST 3: Host creates valid charger
    // Expected: 201 Created, verificationStatus = PENDING, status = INACTIVE
    // ----------------------------------------------------
    const validChargerData = {
      title: 'GreenWay Fast Charger Point',
      description: 'Reliable 22kW Wallbox located at private driveway with 24/7 CCTV and covered parking.',
      address: 'Plot 42, Sector 18',
      city: 'Gurugram',
      state: 'Haryana',
      postalCode: '122001',
      country: 'India',
      latitude: 28.4595,
      longitude: 77.0266,
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 22.0,
      chargingSpeed: 'FAST',
      pricing: {
        type: 'PER_KWH',
        amount: 14.5,
        currency: 'INR'
      },
      amenities: ['Covered Parking', 'WiFi', 'CCTV', 'Waiting Area'],
      images: ['https://images.unsplash.com/photo-1593941707882-a5bba14938c7']
    };

    const t3 = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostACookie },
      body: JSON.stringify(validChargerData)
    });
    const chargerA = t3.data?.data?.charger;
    assert(
      t3.status === 201 &&
      t3.data?.success === true &&
      chargerA?.title === 'GreenWay Fast Charger Point' &&
      chargerA?.verificationStatus === 'PENDING' &&
      chargerA?.status === 'INACTIVE' &&
      chargerA?.location?.type === 'Point' &&
      chargerA?.location?.coordinates[0] === 77.0266 &&
      chargerA?.location?.coordinates[1] === 28.4595,
      'Host creates valid charger: Success, GeoJSON [lng, lat], verificationStatus = PENDING, status = INACTIVE'
    );

    // ----------------------------------------------------
    // TEST 4: Host gets own chargers
    // Expected: Returns only Host A's chargers
    // ----------------------------------------------------
    const t4 = await request('/host/chargers', {
      headers: { Cookie: hostACookie }
    });
    assert(
      t4.status === 200 &&
      t4.data?.success === true &&
      Array.isArray(t4.data?.data?.chargers) &&
      t4.data?.data?.chargers.length === 1 &&
      t4.data?.data?.chargers[0]._id === chargerA._id,
      "Host gets own chargers: Returns only Host A's chargers"
    );

    // ----------------------------------------------------
    // TEST 5: Host edits own charger
    // ----------------------------------------------------
    const t5 = await request(`/host/chargers/${chargerA._id}`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        title: 'GreenWay Fast Hub 22kW',
        description: 'Updated description: 24/7 security guard on premise'
      })
    });
    assert(
      t5.status === 200 &&
      t5.data?.success === true &&
      t5.data?.data?.charger?.title === 'GreenWay Fast Hub 22kW',
      'Host edits own charger: Title and description updated successfully'
    );

    // ----------------------------------------------------
    // TEST 6: Host unlists own charger
    // ----------------------------------------------------
    const t6 = await request(`/host/chargers/${chargerA._id}/status`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({ status: 'UNLISTED' })
    });
    assert(
      t6.status === 200 &&
      t6.data?.success === true &&
      t6.data?.data?.charger?.status === 'UNLISTED',
      'Host unlists own charger: Listing status successfully transitioned to UNLISTED'
    );

    // ----------------------------------------------------
    // TEST 7: Host reactivates approved charger
    // (Simulate Admin having APPROVED this charger in the DB)
    // ----------------------------------------------------
    await Charger.findByIdAndUpdate(chargerA._id, { verificationStatus: 'APPROVED' });

    const t7 = await request(`/host/chargers/${chargerA._id}/status`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({ status: 'ACTIVE' })
    });
    assert(
      t7.status === 200 &&
      t7.data?.success === true &&
      t7.data?.data?.charger?.status === 'ACTIVE',
      'Host reactivates approved charger: Status successfully transitions to ACTIVE'
    );

    // ----------------------------------------------------
    // TEST 8: Host attempts to reactivate PENDING charger
    // (Create new charger which is PENDING, then attempt to activate)
    // ----------------------------------------------------
    const pendingChargerRes = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        ...validChargerData,
        title: 'Pending Charger Test'
      })
    });
    const pendingChargerId = pendingChargerRes.data?.data?.charger?._id;

    const t8 = await request(`/host/chargers/${pendingChargerId}/status`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({ status: 'ACTIVE' })
    });
    assert(
      t8.status === 400 &&
      t8.data?.success === false &&
      t8.data?.message?.includes('APPROVED'),
      'Host attempts to reactivate PENDING charger: Rejected with 400 (Cannot activate unapproved charger)'
    );

    // ----------------------------------------------------
    // TEST 9: Host attempts to modify verificationStatus
    // ----------------------------------------------------
    const t9 = await request(`/host/chargers/${pendingChargerId}`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        verificationStatus: 'APPROVED',
        adminApproval: true
      })
    });
    const verifyT9 = await request(`/host/chargers/${pendingChargerId}`, {
      headers: { Cookie: hostACookie }
    });
    assert(
      verifyT9.status === 200 &&
      verifyT9.data?.data?.charger?.verificationStatus === 'PENDING',
      'Host attempts to modify verificationStatus: Privileged field stripped, remains PENDING'
    );

    // ----------------------------------------------------
    // TEST 10: Host attempts to change charger owner
    // ----------------------------------------------------
    const t10 = await request(`/host/chargers/${pendingChargerId}`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        host: '507f1f77bcf86cd799439011'
      })
    });
    const verifyT10 = await Charger.findById(pendingChargerId);
    assert(
      verifyT10?.host?.toString() !== '507f1f77bcf86cd799439011',
      'Host attempts to change charger owner: Ownership protected, host unchanged'
    );

    // ----------------------------------------------------
    // TEST 11: Host A accesses Host B charger
    // ----------------------------------------------------
    const hostBChargerRes = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostBCookie },
      body: JSON.stringify({
        ...validChargerData,
        title: "Bob's Fast Charger"
      })
    });
    const hostBChargerId = hostBChargerRes.data?.data?.charger?._id;

    const t11 = await request(`/host/chargers/${hostBChargerId}`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({ title: 'Hacked by Host A' })
    });
    assert(
      (t11.status === 404 || t11.status === 403) &&
      t11.data?.success === false,
      "Host A accesses Host B charger: Rejected with safe 404/403 (Cross-tenant ownership secured)"
    );

    // ----------------------------------------------------
    // TEST 12: Driver attempts to create charger
    // ----------------------------------------------------
    const t12 = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: driverCookie },
      body: JSON.stringify(validChargerData)
    });
    assert(
      t12.status === 403 &&
      t12.data?.success === false &&
      t12.data?.message?.includes('insufficient permissions'),
      'Driver attempts to create charger: Rejected with HTTP 403 Forbidden'
    );

    // ----------------------------------------------------
    // TEST 13: Unauthenticated user attempts charger creation
    // ----------------------------------------------------
    const t13 = await request('/host/chargers', {
      method: 'POST',
      body: JSON.stringify(validChargerData)
    });
    assert(
      t13.status === 401 &&
      t13.data?.success === false,
      'Unauthenticated user attempts charger creation: Rejected with HTTP 401 Unauthorized'
    );

    // ----------------------------------------------------
    // TEST 14: Invalid latitude
    // ----------------------------------------------------
    const t14 = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        ...validChargerData,
        latitude: 155.0 // Invalid > 90
      })
    });
    assert(
      t14.status === 400 &&
      t14.data?.success === false &&
      t14.data?.message?.includes('Latitude'),
      'Invalid latitude: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 15: Invalid longitude
    // ----------------------------------------------------
    const t15 = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        ...validChargerData,
        longitude: -250.0 // Invalid < -180
      })
    });
    assert(
      t15.status === 400 &&
      t15.data?.success === false &&
      t15.data?.message?.includes('Longitude'),
      'Invalid longitude: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 16: Invalid power output
    // ----------------------------------------------------
    const t16 = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        ...validChargerData,
        powerOutput: -10.0 // Negative power
      })
    });
    assert(
      t16.status === 400 &&
      t16.data?.success === false &&
      t16.data?.message?.includes('Power output'),
      'Invalid power output: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 17: Invalid pricing amount
    // ----------------------------------------------------
    const t17 = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        ...validChargerData,
        pricing: { amount: -50, type: 'PER_KWH' }
      })
    });
    assert(
      t17.status === 400 &&
      t17.data?.success === false &&
      t17.data?.message?.includes('Pricing amount'),
      'Invalid pricing amount: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 18: Duplicate / invalid enum data handling
    // ----------------------------------------------------
    const t18 = await request('/host/chargers', {
      method: 'POST',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        ...validChargerData,
        chargerType: 'FUSION_REACTOR' // Unknown charger type
      })
    });
    assert(
      t18.status === 400 &&
      t18.data?.success === false &&
      t18.data?.message?.includes('Invalid charger type'),
      'Duplicate / invalid data handling: Clear validation error returned'
    );

    // ----------------------------------------------------
    // TEST 19: Existing Driver authentication & vehicles still work
    // ----------------------------------------------------
    const t19 = await request('/vehicles', {
      headers: { Cookie: driverCookie }
    });
    assert(
      t19.status === 200 &&
      t19.data?.success === true,
      'Existing Driver authentication & vehicle API still works: No regression'
    );

    // ----------------------------------------------------
    // TEST 20: Existing Host login/logout still works
    // ----------------------------------------------------
    const hostLogin = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'alice@host.com',
        password: 'Password@123'
      })
    });
    const hostFreshCookie = hostLogin.cookies?.split(';')[0];
    const hostLogout = await request('/auth/logout', {
      method: 'POST',
      headers: { Cookie: hostFreshCookie }
    });
    assert(
      hostLogin.status === 200 &&
      hostLogin.data?.data?.user?.email === 'alice@host.com' &&
      hostLogout.status === 200 &&
      hostLogout.data?.success === true,
      'Existing Host login and logout works cleanly: No regression'
    );

    // ----------------------------------------------------
    // TEST 21: Admin authentication still works
    // ----------------------------------------------------
    const t21 = await request('/auth/role-test/admin', {
      headers: { Cookie: adminCookie }
    });
    assert(
      t21.status === 200 &&
      t21.data?.success === true &&
      t21.data?.data?.user?.role === 'admin',
      'Admin authentication still works: No regression'
    );

    // ----------------------------------------------------
    // TEST 22 (BONUS SPEC): Re-verification rule
    // Material spec change on APPROVED charger resets to PENDING & INACTIVE
    // ----------------------------------------------------
    // Charger A is currently APPROVED and ACTIVE
    const t22 = await request(`/host/chargers/${chargerA._id}`, {
      method: 'PATCH',
      headers: { Cookie: hostACookie },
      body: JSON.stringify({
        powerOutput: 50.0, // Material specification change: 22 -> 50 kW
        chargerType: 'DC_FAST'
      })
    });
    assert(
      t22.status === 200 &&
      t22.data?.data?.charger?.powerOutput === 50 &&
      t22.data?.data?.charger?.verificationStatus === 'PENDING' &&
      t22.data?.data?.charger?.status === 'INACTIVE',
      'Re-verification rule: Material spec update on APPROVED charger automatically resets verificationStatus to PENDING and status to INACTIVE'
    );

  } catch (err) {
    console.error('Test execution error:', err);
    process.exitCode = 1;
  } finally {
    console.log('\n====================================================');
    console.log(`MODULE 4 TEST SUITE FINISHED: ${testPassed} / ${testTotal} TESTS PASSED`);
    console.log('====================================================\n');

    server.close();
    await mongoose.connection.close();
    await mongod.stop();
    process.exit(process.exitCode || 0);
  }
};

runTests();
