import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Vehicle } from '../src/models/vehicle.model.js';
import { seedAdminUser } from '../src/scripts/seedAdmin.js';
import { config } from '../src/config/env.js';

let mongod;
let server;
let baseUrl;

const runTests = async () => {
  console.log('====================================================');
  console.log('STARTING EV-SHARE MODULE 3 VERIFICATION TEST SUITE');
  console.log('====================================================\n');

  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  console.log('[Setup] In-memory MongoDB connected at:', uri);

  const TEST_PORT = 5066;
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
    // SETUP ACCOUNTS: Driver A, Driver B, Host
    // ----------------------------------------------------
    const driverAReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Alex',
        email: 'alex@driver.com',
        mobile: '+1111111111',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driverACookie = driverAReg.cookies?.split(';')[0];

    const driverBReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Bob',
        email: 'bob@driver.com',
        mobile: '+2222222222',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'MG Comet',
        connectorType: 'TYPE_2'
      })
    });
    const driverBCookie = driverBReg.cookies?.split(';')[0];

    const hostReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Helen',
        email: 'helen@host.com',
        mobile: '+3333333333',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Sector 62, Noida',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const hostCookie = hostReg.cookies?.split(';')[0];

    // ----------------------------------------------------
    // TEST 1: Driver gets own profile
    // ----------------------------------------------------
    const t1 = await request('/users/profile', {
      headers: { Cookie: driverACookie }
    });
    assert(
      t1.status === 200 &&
      t1.data?.success === true &&
      t1.data?.data?.user?.email === 'alex@driver.com' &&
      t1.data?.data?.user?.role === 'driver',
      'Driver gets own profile: HTTP 200 with driver profile details'
    );

    // ----------------------------------------------------
    // TEST 2: Driver updates own profile
    // ----------------------------------------------------
    const t2 = await request('/users/profile', {
      method: 'PATCH',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        name: 'Alex Updated',
        mobile: '+1999999999'
      })
    });
    assert(
      t2.status === 200 &&
      t2.data?.success === true &&
      t2.data?.data?.user?.name === 'Alex Updated' &&
      t2.data?.data?.user?.mobile === '+1999999999',
      'Driver updates own profile: Name and mobile successfully updated'
    );

    // ----------------------------------------------------
    // TEST 3: Driver tries to change role through profile API
    // ----------------------------------------------------
    const t3 = await request('/users/profile', {
      method: 'PATCH',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        role: 'admin' // Attempt privilege escalation
      })
    });
    const verifyT3 = await request('/users/profile', {
      headers: { Cookie: driverACookie }
    });
    assert(
      verifyT3.status === 200 &&
      verifyT3.data?.data?.user?.role === 'driver',
      'Driver tries to change role through profile API: Privilege escalation ignored, role remains driver'
    );

    // ----------------------------------------------------
    // TEST 4: Driver creates vehicle
    // ----------------------------------------------------
    const v1Payload = {
      make: 'Tata',
      model: 'Nexon EV',
      variant: 'Empowered Plus',
      registrationNumber: 'DL01EV1001',
      batteryCapacity: 40.5,
      connectorType: 'CCS2',
      chargingType: 'BOTH',
      year: 2024
    };
    const t4 = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driverACookie },
      body: JSON.stringify(v1Payload)
    });
    const vehicle1 = t4.data?.data?.vehicle;
    assert(
      t4.status === 201 &&
      t4.data?.success === true &&
      vehicle1?.make === 'Tata' &&
      vehicle1?.registrationNumber === 'DL01EV1001',
      'Driver creates vehicle: HTTP 201 with created vehicle object'
    );

    // ----------------------------------------------------
    // TEST 5: Driver gets own vehicles
    // ----------------------------------------------------
    const t5 = await request('/vehicles', {
      headers: { Cookie: driverACookie }
    });
    // Note: Driver A registered with 'vehicleName: Tata Nexon EV', which auto-created vehicle 1,
    // and then created vehicle DL01EV1001 in Test 4. Both belong to Driver A.
    assert(
      t5.status === 200 &&
      t5.data?.success === true &&
      Array.isArray(t5.data?.data?.vehicles) &&
      t5.data?.data?.vehicles.length === 2 &&
      t5.data?.data?.vehicles.some((v) => v._id === vehicle1._id),
      'Driver gets own vehicles: Returns only their own registered vehicles (including auto-created vehicle)'
    );

    // ----------------------------------------------------
    // TEST 6: Driver updates own vehicle
    // ----------------------------------------------------
    const t6 = await request(`/vehicles/${vehicle1._id}`, {
      method: 'PATCH',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        variant: 'Max Long Range',
        batteryCapacity: 45.0
      })
    });
    assert(
      t6.status === 200 &&
      t6.data?.success === true &&
      t6.data?.data?.vehicle?.variant === 'Max Long Range' &&
      t6.data?.data?.vehicle?.batteryCapacity === 45,
      'Driver updates own vehicle: Vehicle variant and battery capacity updated'
    );

    // ----------------------------------------------------
    // TEST 7: Driver deletes own vehicle
    // (Create a temporary vehicle to delete)
    // ----------------------------------------------------
    const tempVRes = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        make: 'MG',
        model: 'Comet EV',
        registrationNumber: 'DL01EV9999',
        batteryCapacity: 17.3,
        connectorType: 'TYPE_2'
      })
    });
    const tempVId = tempVRes.data?.data?.vehicle?._id;
    const t7 = await request(`/vehicles/${tempVId}`, {
      method: 'DELETE',
      headers: { Cookie: driverACookie }
    });
    assert(
      t7.status === 200 &&
      t7.data?.success === true,
      'Driver deletes own vehicle: Successfully deleted'
    );

    // ----------------------------------------------------
    // TEST 8: Driver sets vehicle as primary
    // ----------------------------------------------------
    // Add a second vehicle for Driver A
    const v2Res = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        make: 'Hyundai',
        model: 'Ioniq 5',
        registrationNumber: 'DL01EV2002',
        batteryCapacity: 72.6,
        connectorType: 'CCS2',
        chargingType: 'BOTH'
      })
    });
    const vehicle2 = v2Res.data?.data?.vehicle;

    // Set vehicle 2 as primary
    const t8 = await request(`/vehicles/${vehicle2._id}/primary`, {
      method: 'PATCH',
      headers: { Cookie: driverACookie }
    });
    // Check vehicle list to verify mutual exclusivity
    const checkT8 = await request('/vehicles', {
      headers: { Cookie: driverACookie }
    });
    const listT8 = checkT8.data?.data?.vehicles;
    const v2InList = listT8.find((v) => v._id === vehicle2._id);
    const v1InList = listT8.find((v) => v._id === vehicle1._id);
    assert(
      t8.status === 200 &&
      v2InList?.isPrimary === true &&
      v1InList?.isPrimary === false,
      'Driver sets vehicle as primary: Vehicle 2 is primary, Vehicle 1 is non-primary'
    );

    // ----------------------------------------------------
    // TEST 9: First vehicle created is automatically primary
    // ----------------------------------------------------
    // Create Driver C without vehicle info initially to test first vehicle created behavior
    const driverCReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Charlie',
        email: 'charlie@driver.com',
        mobile: '+4444444444',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Mahindra XUV400',
        connectorType: 'CCS2'
      })
    });
    const driverCCookie = driverCReg.cookies?.split(';')[0];
    // Driver C already has their auto-created registration vehicle as primary:
    const t9List = await request('/vehicles', {
      headers: { Cookie: driverCCookie }
    });
    assert(
      t9List.status === 200 &&
      t9List.data?.data?.vehicles?.length === 1 &&
      t9List.data?.data?.vehicles[0]?.isPrimary === true,
      'First vehicle created (via driver registration): Automatically set as primary'
    );

    // ----------------------------------------------------
    // TEST 10: Delete primary vehicle while another vehicle exists
    // ----------------------------------------------------
    // Driver A currently has Vehicle 2 as primary and Vehicle 1 as secondary.
    // Delete Vehicle 2:
    const t10 = await request(`/vehicles/${vehicle2._id}`, {
      method: 'DELETE',
      headers: { Cookie: driverACookie }
    });
    // Check if Vehicle 1 is promoted to primary:
    const checkT10 = await request('/vehicles', {
      headers: { Cookie: driverACookie }
    });
    const remainingVehicle = checkT10.data?.data?.vehicles[0];
    assert(
      t10.status === 200 &&
      remainingVehicle?._id === vehicle1._id &&
      remainingVehicle?.isPrimary === true,
      'Delete primary vehicle: Remaining vehicle automatically promoted to primary'
    );

    // ----------------------------------------------------
    // TEST 11: Driver attempts to access another user's vehicle
    // ----------------------------------------------------
    // Driver B's vehicle ID
    const driverBVehiclesRes = await request('/vehicles', {
      headers: { Cookie: driverBCookie }
    });
    const driverBVehicleId = driverBVehiclesRes.data?.data?.vehicles[0]?._id;
    // Driver A tries to GET Driver B's vehicle
    const t11 = await request(`/vehicles/${driverBVehicleId}`, {
      headers: { Cookie: driverACookie }
    });
    assert(
      (t11.status === 404 || t11.status === 403) &&
      t11.data?.success === false,
      "Driver attempts to access another user's vehicle: Rejected with 404 (ownership secured)"
    );

    // ----------------------------------------------------
    // TEST 12: Host calls vehicle API
    // ----------------------------------------------------
    const t12 = await request('/vehicles', {
      headers: { Cookie: hostCookie }
    });
    assert(
      t12.status === 403 &&
      t12.data?.success === false &&
      t12.data?.message?.includes('insufficient permissions'),
      'Host calls vehicle API: Rejected with HTTP 403 Forbidden'
    );

    // ----------------------------------------------------
    // TEST 13: Unauthenticated user calls vehicle API
    // ----------------------------------------------------
    const t13 = await request('/vehicles');
    assert(
      t13.status === 401 &&
      t13.data?.success === false,
      'Unauthenticated user calls vehicle API: Rejected with HTTP 401 Unauthorized'
    );

    // ----------------------------------------------------
    // TEST 14: Duplicate vehicle registration number for same user
    // ----------------------------------------------------
    const t14 = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        make: 'Tata',
        model: 'Tigor EV',
        registrationNumber: 'DL01EV1001', // already registered by Driver A
        batteryCapacity: 26.0,
        connectorType: 'CCS2'
      })
    });
    assert(
      t14.status === 409 &&
      t14.data?.success === false &&
      t14.data?.message?.includes('already registered'),
      'Duplicate vehicle registration number for same user: Rejected with HTTP 409 Conflict'
    );

    // ----------------------------------------------------
    // TEST 15: Invalid connector type
    // ----------------------------------------------------
    const t15 = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        make: 'Tesla',
        model: 'Model 3',
        registrationNumber: 'DL01EV5005',
        batteryCapacity: 60.0,
        connectorType: 'INVALID_SUPER_PLUG'
      })
    });
    assert(
      t15.status === 400 &&
      t15.data?.success === false &&
      t15.data?.message?.includes('Invalid connector type'),
      'Invalid connector type: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 16: Invalid battery capacity
    // ----------------------------------------------------
    const t16 = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driverACookie },
      body: JSON.stringify({
        make: 'Tesla',
        model: 'Model 3',
        registrationNumber: 'DL01EV6006',
        batteryCapacity: -25.0, // Negative capacity
        connectorType: 'CCS2'
      })
    });
    assert(
      t16.status === 400 &&
      t16.data?.success === false &&
      t16.data?.message?.includes('Battery capacity must be a positive number'),
      'Invalid battery capacity: Rejected with HTTP 400 Bad Request'
    );

    // ----------------------------------------------------
    // TEST 17: Refresh Driver Dashboard (Verify session with GET /api/auth/me)
    // ----------------------------------------------------
    const t17 = await request('/auth/me', {
      headers: { Cookie: driverACookie }
    });
    assert(
      t17.status === 200 &&
      t17.data?.data?.user?.email === 'alex@driver.com' &&
      t17.data?.data?.user?.role === 'driver',
      'Refresh Driver Dashboard: Session validated and active driver restored'
    );

    // ----------------------------------------------------
    // TEST 18: Regression check: Existing Login/Logout functionality
    // ----------------------------------------------------
    // Login
    const loginRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'alex@driver.com',
        password: 'Password@123'
      })
    });
    const newCookie = loginRes.cookies?.split(';')[0];
    // Logout
    const logoutRes = await request('/auth/logout', {
      method: 'POST',
      headers: { Cookie: newCookie }
    });
    assert(
      loginRes.status === 200 &&
      loginRes.data?.data?.user?.email === 'alex@driver.com' &&
      logoutRes.status === 200 &&
      logoutRes.data?.success === true,
      'Regression check: Login and Logout work cleanly without degradation'
    );

  } catch (err) {
    console.error('Test execution error:', err);
    process.exitCode = 1;
  } finally {
    console.log('\n====================================================');
    console.log(`MODULE 3 TEST SUITE FINISHED: ${testPassed} / ${testTotal} TESTS PASSED`);
    console.log('====================================================\n');

    server.close();
    await mongoose.connection.close();
    await mongod.stop();
    process.exit(process.exitCode || 0);
  }
};

runTests();
