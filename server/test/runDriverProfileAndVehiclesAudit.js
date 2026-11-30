import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Vehicle } from '../src/models/vehicle.model.js';

let mongod;
let server;
let baseUrl;

const runAudit = async () => {
  console.log('================================================================');
  console.log('EV-SHARE MODULE 2 AUDIT: DRIVER PROFILE & VEHICLES VERIFICATION');
  console.log('================================================================\n');

  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  const TEST_PORT = 5077;
  server = app.listen(TEST_PORT);
  baseUrl = `http://localhost:${TEST_PORT}/api`;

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
    // -------------------------------------------------------------------------
    // 1. REGISTRATION & AUTOMATIC VEHICLE CREATION
    // -------------------------------------------------------------------------
    const driver1Reg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Alice Driver',
        email: 'alice@driver.com',
        mobile: '+1 (555) 000-1111',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Hyundai Kona EV',
        connectorType: 'CCS2'
      })
    });
    const driver1Cookie = driver1Reg.cookies?.split(';')[0];

    assert(
      driver1Reg.status === 201 &&
      driver1Reg.data?.data?.user?.email === 'alice@driver.com' &&
      driver1Reg.data?.data?.user?.mobile === '+15550001111',
      'Driver registered with formatted mobile is canonicalized to +15550001111'
    );

    // 2. Newly registered Driver vehicle automatically appears
    const vList1 = await request('/vehicles', {
      headers: { Cookie: driver1Cookie }
    });
    assert(
      vList1.status === 200 &&
      Array.isArray(vList1.data?.data?.vehicles) &&
      vList1.data?.data?.vehicles.length === 1 &&
      vList1.data?.data?.vehicles[0]?.make === 'Hyundai' &&
      vList1.data?.data?.vehicles[0]?.isPrimary === true,
      'Newly registered Driver automatically has primary vehicle in My Vehicles list'
    );
    const autoVehicleId = vList1.data?.data?.vehicles[0]?._id;

    // -------------------------------------------------------------------------
    // 3. PERSISTENCE ACROSS SESSIONS (LOGOUT AND LOGIN)
    // -------------------------------------------------------------------------
    await request('/auth/logout', {
      method: 'POST',
      headers: { Cookie: driver1Cookie }
    });

    const loginRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'alice@driver.com',
        password: 'Password@123'
      })
    });
    const driver1NewCookie = loginRes.cookies?.split(';')[0];

    const vListAfterLogin = await request('/vehicles', {
      headers: { Cookie: driver1NewCookie }
    });
    assert(
      vListAfterLogin.status === 200 &&
      vListAfterLogin.data?.data?.vehicles?.length === 1 &&
      vListAfterLogin.data?.data?.vehicles[0]?._id === autoVehicleId,
      'Vehicle persists across user logout and re-login'
    );

    // -------------------------------------------------------------------------
    // 4. ADD ADDITIONAL VEHICLE
    // -------------------------------------------------------------------------
    const addVRes = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        make: 'MG',
        model: 'ZS EV',
        variant: 'Exclusive Plus',
        registrationNumber: 'DL-01-EV-2024',
        batteryCapacity: 50.3,
        connectorType: 'CCS2',
        chargingType: 'DC',
        year: 2024
      })
    });
    const secondVehicleId = addVRes.data?.data?.vehicle?._id;
    assert(
      addVRes.status === 201 &&
      addVRes.data?.data?.vehicle?.make === 'MG' &&
      addVRes.data?.data?.vehicle?.isPrimary === false,
      'Driver can add second vehicle (defaults to isPrimary: false)'
    );

    // -------------------------------------------------------------------------
    // 5. UPDATE VEHICLE DETAILS
    // -------------------------------------------------------------------------
    const updateVRes = await request(`/vehicles/${secondVehicleId}`, {
      method: 'PATCH',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        variant: 'Updated Long Range',
        batteryCapacity: 52.0
      })
    });
    assert(
      updateVRes.status === 200 &&
      updateVRes.data?.data?.vehicle?.variant === 'Updated Long Range' &&
      updateVRes.data?.data?.vehicle?.batteryCapacity === 52,
      'Driver can update own vehicle supported details'
    );

    // -------------------------------------------------------------------------
    // 6. SET PRIMARY VEHICLE (MUTUALLY EXCLUSIVE)
    // -------------------------------------------------------------------------
    const setPrimaryRes = await request(`/vehicles/${secondVehicleId}/primary`, {
      method: 'PATCH',
      headers: { Cookie: driver1NewCookie }
    });
    const vListAfterSetPrimary = await request('/vehicles', {
      headers: { Cookie: driver1NewCookie }
    });
    const primaryCount = vListAfterSetPrimary.data?.data?.vehicles?.filter(v => v.isPrimary).length;
    const isSecondPrimary = vListAfterSetPrimary.data?.data?.vehicles?.find(v => v._id === secondVehicleId)?.isPrimary;
    const isAutoPrimary = vListAfterSetPrimary.data?.data?.vehicles?.find(v => v._id === autoVehicleId)?.isPrimary;
    assert(
      setPrimaryRes.status === 200 &&
      primaryCount === 1 &&
      isSecondPrimary === true &&
      isAutoPrimary === false,
      'Setting primary vehicle ensures strict mutual exclusivity (exactly one primary)'
    );

    // -------------------------------------------------------------------------
    // 7. DELETE PRIMARY VEHICLE WITH AUTOMATIC RE-ASSIGNMENT
    // -------------------------------------------------------------------------
    const deletePrimaryRes = await request(`/vehicles/${secondVehicleId}`, {
      method: 'DELETE',
      headers: { Cookie: driver1NewCookie }
    });
    const vListAfterDelete = await request('/vehicles', {
      headers: { Cookie: driver1NewCookie }
    });
    assert(
      deletePrimaryRes.status === 200 &&
      vListAfterDelete.data?.data?.vehicles?.length === 1 &&
      vListAfterDelete.data?.data?.vehicles[0]?._id === autoVehicleId &&
      vListAfterDelete.data?.data?.vehicles[0]?.isPrimary === true,
      'Deleting primary vehicle automatically promotes remaining vehicle to primary'
    );

    // -------------------------------------------------------------------------
    // 8. HORIZONTAL PRIVILEGE ESCALATION PREVENTION (DRIVER B VS DRIVER A)
    // -------------------------------------------------------------------------
    const driver2Reg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Bob Driver',
        email: 'bob@driver.com',
        mobile: '+1 (555) 000-2222',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Tiago EV',
        connectorType: 'CCS2'
      })
    });
    const driver2Cookie = driver2Reg.cookies?.split(';')[0];

    // Driver 2 tries to GET Driver 1's vehicle
    const stealGetRes = await request(`/vehicles/${autoVehicleId}`, {
      headers: { Cookie: driver2Cookie }
    });
    // Driver 2 tries to PATCH Driver 1's vehicle
    const stealPatchRes = await request(`/vehicles/${autoVehicleId}`, {
      method: 'PATCH',
      headers: { Cookie: driver2Cookie },
      body: JSON.stringify({ make: 'HackedMake' })
    });
    // Driver 2 tries to DELETE Driver 1's vehicle
    const stealDeleteRes = await request(`/vehicles/${autoVehicleId}`, {
      method: 'DELETE',
      headers: { Cookie: driver2Cookie }
    });
    assert(
      stealGetRes.status === 404 &&
      stealPatchRes.status === 404 &&
      stealDeleteRes.status === 404,
      'Strict server-side ownership: Driver cannot view, edit, or delete another driver vehicle (404 Not Found)'
    );

    // -------------------------------------------------------------------------
    // 9. REJECT INVALID CONNECTOR TYPE & NEGATIVE BATTERY CAPACITY
    // -------------------------------------------------------------------------
    const invalidConnRes = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        make: 'Tesla',
        model: 'Model Y',
        registrationNumber: 'DL-01-TEST-1',
        batteryCapacity: 75,
        connectorType: 'NON_EXISTENT_CONNECTOR'
      })
    });
    const negativeBatteryRes = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        make: 'Tesla',
        model: 'Model Y',
        registrationNumber: 'DL-01-TEST-2',
        batteryCapacity: -10,
        connectorType: 'CCS2'
      })
    });
    assert(
      invalidConnRes.status === 400 &&
      negativeBatteryRes.status === 400,
      'Invalid connector types and non-positive battery capacities are rejected with HTTP 400'
    );

    // -------------------------------------------------------------------------
    // 10. REJECT DUPLICATE VEHICLE REGISTRATION NUMBER PER DRIVER
    // -------------------------------------------------------------------------
    const existingRegNum = vListAfterDelete.data?.data?.vehicles[0]?.registrationNumber;
    const dupRegRes = await request('/vehicles', {
      method: 'POST',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        make: 'Hyundai',
        model: 'Ioniq',
        registrationNumber: existingRegNum,
        batteryCapacity: 50,
        connectorType: 'CCS2'
      })
    });
    assert(
      dupRegRes.status === 409 &&
      dupRegRes.data?.message?.includes('already registered to your account'),
      'Duplicate registration number for same user rejected with HTTP 409 Conflict'
    );

    // -------------------------------------------------------------------------
    // 11. ROLE-BASED ACCESS CONTROL ON VEHICLE ENDPOINTS
    // -------------------------------------------------------------------------
    const hostReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Heather Host',
        email: 'heather@host.com',
        mobile: '+1 (555) 000-3333',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Downtown charging lot',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const hostCookie = hostReg.cookies?.split(';')[0];

    const hostVehiclesRes = await request('/vehicles', {
      headers: { Cookie: hostCookie }
    });
    const unauthVehiclesRes = await request('/vehicles');
    assert(
      hostVehiclesRes.status === 403 &&
      unauthVehiclesRes.status === 401,
      'Vehicle endpoints strictly restricted: Host gets 403, Unauthenticated gets 401'
    );

    // -------------------------------------------------------------------------
    // 12. DRIVER PROFILE RETRIEVAL
    // -------------------------------------------------------------------------
    const profileRes = await request('/users/profile', {
      headers: { Cookie: driver1NewCookie }
    });
    assert(
      profileRes.status === 200 &&
      profileRes.data?.data?.user?.email === 'alice@driver.com' &&
      profileRes.data?.data?.user?.role === 'driver' &&
      profileRes.data?.data?.user?.name === 'Alice Driver',
      'GET /api/users/profile returns authenticated driver details'
    );

    // -------------------------------------------------------------------------
    // 13. DRIVER PROFILE UPDATE WITH CANONICAL MOBILE NORMALIZATION
    // -------------------------------------------------------------------------
    const updateProfileRes = await request('/users/profile', {
      method: 'PATCH',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        name: 'Alice D. Senior',
        mobile: '+1-555-888-9999' // hyphenated formatting
      })
    });
    assert(
      updateProfileRes.status === 200 &&
      updateProfileRes.data?.data?.user?.name === 'Alice D. Senior' &&
      updateProfileRes.data?.data?.user?.mobile === '+15558889999',
      'Driver profile update canonicalizes formatted mobile number to +15558889999'
    );

    // -------------------------------------------------------------------------
    // 14. PROFILE UPDATE MOBILE COLLISION DETECTION
    // -------------------------------------------------------------------------
    // Driver 1 attempts to update mobile to Driver 2's mobile ('+15550002222') using formatted input
    const collideProfileRes = await request('/users/profile', {
      method: 'PATCH',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        mobile: '+1 (555) 000-2222'
      })
    });
    assert(
      collideProfileRes.status === 409 &&
      collideProfileRes.data?.message?.includes('already exists'),
      'Profile update rejects colliding mobile number with HTTP 409 Conflict'
    );

    // -------------------------------------------------------------------------
    // 15. PROFILE UPDATE TAMPER-PROOF IMMUTABILITY OF PRIVILEGED FIELDS
    // -------------------------------------------------------------------------
    const tamperRes = await request('/users/profile', {
      method: 'PATCH',
      headers: { Cookie: driver1NewCookie },
      body: JSON.stringify({
        role: 'admin',
        status: 'suspended',
        tokenVersion: 999,
        password: 'HackedPassword@123',
        email: 'hacked@driver.com'
      })
    });
    const verifyProfile = await request('/users/profile', {
      headers: { Cookie: driver1NewCookie }
    });
    assert(
      tamperRes.status === 200 &&
      verifyProfile.data?.data?.user?.role === 'driver' &&
      verifyProfile.data?.data?.user?.status === 'active' &&
      verifyProfile.data?.data?.user?.email === 'alice@driver.com',
      'Tampering with role, status, email, password, and tokenVersion via profile update is safely stripped'
    );

  } catch (err) {
    console.error('Audit execution error:', err);
    process.exitCode = 1;
  } finally {
    console.log('\n================================================================');
    console.log(`EV-SHARE MODULE 2 AUDIT FINISHED: ${testPassed} / ${testTotal} TESTS PASSED`);
    console.log('================================================================\n');

    server.close();
    await mongoose.connection.close();
    await mongod.stop();
    process.exit(process.exitCode || 0);
  }
};

runAudit();
