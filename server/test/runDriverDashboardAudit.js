import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User, Vehicle, Charger, Booking } from '../src/models/index.js';

let mongod;
let server;
let baseUrl;

const runAudit = async () => {
  console.log('====================================================================');
  console.log('EV-SHARE MODULE 3: DRIVER DASHBOARD API INTEGRATION AUDIT TEST SUITE');
  console.log('====================================================================\n');

  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  // Ensure 2dsphere index for chargers collection geospatial queries
  await Charger.createIndexes();

  const TEST_PORT = 5089;
  server = app.listen(TEST_PORT);
  baseUrl = `http://localhost:${TEST_PORT}/api`;
  console.log(`[Setup] In-memory MongoDB connected, server listening on ${baseUrl}\n`);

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
    // SETUP FIXTURES:
    // 1. Host with approved active charger
    // 2. Active Driver with vehicles and bookings
    // 3. Fresh Driver with zero vehicles and zero bookings
    // -------------------------------------------------------------------------

    // Register Host
    const hostReg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Harry',
        email: 'harry.host@test.com',
        mobile: '+91 98765-43201',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Connaught Place, New Delhi',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const hostCookie = hostReg.cookies?.split(';')[0];
    const hostUser = await User.findOne({ email: 'harry.host@test.com' });

    // Seed Active Approved Charger for discovery
    const testCharger = await Charger.create({
      host: hostUser._id,
      title: 'CP Central Supercharger 50kW',
      address: 'Barakhamba Road',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      location: { type: 'Point', coordinates: [77.2250, 28.6320] },
      chargerType: 'DC_FAST',
      connectorType: 'CCS2',
      powerOutput: 50.0,
      chargingSpeed: 'RAPID',
      pricing: { type: 'PER_KWH', amount: 20, currency: 'INR' },
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    });

    // Register Active Driver (Driver 1)
    const driver1Reg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Dan',
        email: 'dan.driver@test.com',
        mobile: '+91 98765-43202',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driver1Cookie = driver1Reg.cookies?.split(';')[0];
    const driver1User = await User.findOne({ email: 'dan.driver@test.com' });
    const driver1Vehicle = await Vehicle.findOne({ user: driver1User._id });

    // Book a slot for Driver 1 via the actual booking API to produce a 100% compliant booking record
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

    const bookRes = await request('/bookings', {
      method: 'POST',
      headers: { Cookie: driver1Cookie },
      body: JSON.stringify({
        chargerId: testCharger._id.toString(),
        vehicleId: driver1Vehicle._id.toString(),
        date: tomorrowStr,
        startTime: '10:00',
        endTime: '11:00'
      })
    });
    const testBooking = bookRes.data?.data?.booking;

    // Register Fresh Driver (Driver 2)
    // Note: Driver registration creates a primary vehicle automatically from required vehicleName.
    // To test the genuine zero-vehicle state, we clear vehicles for Driver 2 directly in DB.
    const driver2Reg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Fresh Driver Fiona',
        email: 'fiona.driver@test.com',
        mobile: '+91 98765-43203',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'MG ZS EV',
        connectorType: 'CCS2'
      })
    });
    const driver2Cookie = driver2Reg.cookies?.split(';')[0];
    const driver2User = await User.findOne({ email: 'fiona.driver@test.com' });
    // Remove auto-created vehicle to create genuine empty vehicle state
    await Vehicle.deleteMany({ user: driver2User._id });

    // -------------------------------------------------------------------------
    // 1. ACTIVE DRIVER DASHBOARD ENDPOINTS AGGREGATION
    // -------------------------------------------------------------------------
    console.log('[GROUP 1: Active Driver Dashboard API Aggregation]');

    // 1.1 GET /api/vehicles
    const d1VehiclesRes = await request('/vehicles', {
      headers: { Cookie: driver1Cookie }
    });
    assert(
      d1VehiclesRes.status === 200 &&
      d1VehiclesRes.data?.success === true &&
      Array.isArray(d1VehiclesRes.data?.data?.vehicles) &&
      d1VehiclesRes.data?.data?.vehicles.length === 1 &&
      d1VehiclesRes.data?.data?.vehicles[0]?.make === 'Tata' &&
      d1VehiclesRes.data?.data?.vehicles[0]?.isPrimary === true,
      'Active Driver: GET /api/vehicles returns HTTP 200 with vehicle list envelope { success: true, data: { vehicles: [...] } }'
    );

    // 1.2 GET /api/bookings/my?limit=5
    const d1BookingsRes = await request('/bookings/my?limit=5', {
      headers: { Cookie: driver1Cookie }
    });
    assert(
      d1BookingsRes.status === 200 &&
      d1BookingsRes.data?.success === true &&
      Array.isArray(d1BookingsRes.data?.data?.bookings) &&
      d1BookingsRes.data?.data?.bookings.length === 1 &&
      d1BookingsRes.data?.data?.bookings[0]?.bookingCode === testBooking.bookingCode &&
      d1BookingsRes.data?.data?.pagination?.limit === 5,
      'Active Driver: GET /api/bookings/my?limit=5 returns HTTP 200 with populated bookings envelope { success: true, data: { bookings: [...], pagination } }'
    );

    // 1.3 GET /api/chargers/nearby?limit=3
    const d1ChargersRes = await request('/chargers/nearby?limit=3', {
      headers: { Cookie: driver1Cookie }
    });
    assert(
      d1ChargersRes.status === 200 &&
      d1ChargersRes.data?.success === true &&
      Array.isArray(d1ChargersRes.data?.data) &&
      d1ChargersRes.data?.data.length >= 1 &&
      d1ChargersRes.data?.data[0]?._id === testCharger._id.toString(),
      'Active Driver: GET /api/chargers/nearby?limit=3 returns HTTP 200 with discovery envelope { success: true, data: [...], pagination }'
    );

    // 1.4 Simultaneous Parallel Fetch (Promise.all simulating DriverDashboard.jsx)
    const [simVehicles, simBookings, simChargers] = await Promise.all([
      request('/vehicles', { headers: { Cookie: driver1Cookie } }),
      request('/bookings/my?limit=5', { headers: { Cookie: driver1Cookie } }),
      request('/chargers/nearby?limit=3', { headers: { Cookie: driver1Cookie } })
    ]);
    assert(
      simVehicles.status === 200 &&
      simBookings.status === 200 &&
      simChargers.status === 200,
      'Simultaneous parallel invocation of all 3 dashboard APIs succeeds without race conditions'
    );

    // -------------------------------------------------------------------------
    // 2. FRESH DRIVER EMPTY-STATE DATA CONTRACTS
    // -------------------------------------------------------------------------
    console.log('\n[GROUP 2: Fresh Driver Empty State Verification]');

    // 2.1 Fresh Driver GET /api/vehicles with 0 vehicles
    const d2VehiclesRes = await request('/vehicles', {
      headers: { Cookie: driver2Cookie }
    });
    assert(
      d2VehiclesRes.status === 200 &&
      d2VehiclesRes.data?.success === true &&
      Array.isArray(d2VehiclesRes.data?.data?.vehicles) &&
      d2VehiclesRes.data?.data?.vehicles.length === 0,
      'Fresh Driver (0 vehicles): GET /api/vehicles returns HTTP 200 with empty array { vehicles: [] }'
    );

    // 2.2 Fresh Driver GET /api/bookings/my?limit=5 with 0 bookings
    const d2BookingsRes = await request('/bookings/my?limit=5', {
      headers: { Cookie: driver2Cookie }
    });
    assert(
      d2BookingsRes.status === 200 &&
      d2BookingsRes.data?.success === true &&
      Array.isArray(d2BookingsRes.data?.data?.bookings) &&
      d2BookingsRes.data?.data?.bookings.length === 0 &&
      d2BookingsRes.data?.data?.pagination?.total === 0,
      'Fresh Driver (0 bookings): GET /api/bookings/my returns HTTP 200 with empty array { bookings: [], pagination: { total: 0 } }'
    );

    // 2.3 Discovery with no matching chargers in distant radius
    const distantChargersRes = await request('/chargers/nearby?latitude=10.0000&longitude=10.0000&radius=5', {
      headers: { Cookie: driver2Cookie }
    });
    assert(
      distantChargersRes.status === 200 &&
      distantChargersRes.data?.success === true &&
      Array.isArray(distantChargersRes.data?.data) &&
      distantChargersRes.data?.data.length === 0,
      'Discovery with 0 nearby stations: GET /api/chargers/nearby returns HTTP 200 with empty data array { data: [] }'
    );

    // -------------------------------------------------------------------------
    // 3. UNAUTHENTICATED REQUESTS REJECTION
    // -------------------------------------------------------------------------
    console.log('\n[GROUP 3: Unauthenticated Access Rejection]');

    const unauthVehicles = await request('/vehicles');
    const unauthBookings = await request('/bookings/my?limit=5');
    const unauthChargers = await request('/chargers/nearby?limit=3');

    assert(
      unauthVehicles.status === 401 && unauthVehicles.data?.success === false,
      'Unauthenticated GET /api/vehicles is rejected with HTTP 401 Unauthorized'
    );
    assert(
      unauthBookings.status === 401 && unauthBookings.data?.success === false,
      'Unauthenticated GET /api/bookings/my is rejected with HTTP 401 Unauthorized'
    );
    assert(
      unauthChargers.status === 401 && unauthChargers.data?.success === false,
      'Unauthenticated GET /api/chargers/nearby is rejected with HTTP 401 Unauthorized'
    );

    // -------------------------------------------------------------------------
    // 4. ROLE-BASED ACCESS CONTROL (HOST ON DRIVER-ONLY APIS)
    // -------------------------------------------------------------------------
    console.log('\n[GROUP 4: Role-Based Access Control on Dashboard APIs]');

    // Host attempts GET /api/vehicles (Driver only)
    const hostVehiclesRes = await request('/vehicles', {
      headers: { Cookie: hostCookie }
    });
    assert(
      hostVehiclesRes.status === 403 &&
      hostVehiclesRes.data?.success === false &&
      hostVehiclesRes.data?.message?.includes('insufficient permissions'),
      'Host account calling Driver-only GET /api/vehicles is rejected with HTTP 403 Forbidden'
    );

    // Host attempts GET /api/bookings/my (Driver only)
    const hostBookingsRes = await request('/bookings/my?limit=5', {
      headers: { Cookie: hostCookie }
    });
    assert(
      hostBookingsRes.status === 403 &&
      hostBookingsRes.data?.success === false &&
      hostBookingsRes.data?.message?.includes('insufficient permissions'),
      'Host account calling Driver-only GET /api/bookings/my is rejected with HTTP 403 Forbidden'
    );

    // Host calls GET /api/chargers/nearby (Allowed for driver, host, admin)
    const hostChargersRes = await request('/chargers/nearby?limit=3', {
      headers: { Cookie: hostCookie }
    });
    assert(
      hostChargersRes.status === 200 &&
      hostChargersRes.data?.success === true &&
      Array.isArray(hostChargersRes.data?.data),
      'Host account calling GET /api/chargers/nearby is allowed (HTTP 200) following project route policy'
    );

    // -------------------------------------------------------------------------
    // 5. HORIZONTAL ISOLATION & DATA INTEGRITY
    // -------------------------------------------------------------------------
    console.log('\n[GROUP 5: Horizontal Isolation & Ownership]');

    // Fresh Driver (Driver 2) cannot see Driver 1's vehicles
    const d2VehicleCheck = await request('/vehicles', {
      headers: { Cookie: driver2Cookie }
    });
    const d2SeesD1Vehicle = d2VehicleCheck.data?.data?.vehicles?.some(
      (v) => v._id === driver1Vehicle._id.toString()
    );
    assert(
      !d2SeesD1Vehicle,
      'Horizontal isolation: Driver 2 cannot see Driver 1 vehicle in GET /api/vehicles'
    );

    // Fresh Driver (Driver 2) cannot see Driver 1's bookings
    const d2BookingCheck = await request('/bookings/my', {
      headers: { Cookie: driver2Cookie }
    });
    const d2SeesD1Booking = d2BookingCheck.data?.data?.bookings?.some(
      (b) => b._id === testBooking._id.toString()
    );
    assert(
      !d2SeesD1Booking,
      'Horizontal isolation: Driver 2 cannot see Driver 1 booking in GET /api/bookings/my'
    );

  } catch (err) {
    console.error('Audit execution error:', err);
    process.exitCode = 1;
  } finally {
    console.log('\n====================================================================');
    console.log(`DRIVER DASHBOARD AUDIT FINISHED: ${testPassed} / ${testTotal} TESTS PASSED`);
    console.log('====================================================================\n');

    server.close();
    await mongoose.connection.close();
    await mongod.stop();
    process.exit(process.exitCode || 0);
  }
};

runAudit();
