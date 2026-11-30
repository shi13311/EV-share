import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Vehicle } from '../src/models/vehicle.model.js';
import { normalizeMobile } from '../src/validators/auth.validator.js';

let mongod;
let server;
let baseUrl;

function assert(condition, description) {
  if (condition) {
    console.log(`  ✓ [PASS] ${description}`);
  } else {
    console.error(`  ✗ [FAIL] ${description}`);
    process.exitCode = 1;
  }
}

async function request(path, options = {}) {
  const url = `${baseUrl}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-json
  }
  return { status: res.status, headers: res.headers, data };
}

async function runAudit() {
  console.log('====================================================');
  console.log(' EV-SHARE MODULE 1 STEP 2: REGISTRATION & MOBILE AUDIT');
  console.log('====================================================\n');

  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  const TEST_PORT = 5077;
  server = app.listen(TEST_PORT);
  baseUrl = `http://localhost:${TEST_PORT}/api`;

  try {
    console.log('[TEST GROUP 1: Driver Registration Role Validation]');

    // 1.1 Driver missing vehicleName
    const d1 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver One',
        email: 'd1@test.com',
        mobile: '+919876543201',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        connectorType: 'CCS2'
      })
    });
    assert(
      d1.status === 400 && d1.data?.message?.includes('Vehicle name is required'),
      'Driver missing vehicleName is rejected with HTTP 400 Bad Request'
    );

    // 1.2 Driver empty vehicleName
    const d2 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Two',
        email: 'd2@test.com',
        mobile: '+919876543202',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: '   ',
        connectorType: 'CCS2'
      })
    });
    assert(
      d2.status === 400 && d2.data?.message?.includes('Vehicle name is required'),
      'Driver whitespace vehicleName is rejected with HTTP 400 Bad Request'
    );

    // 1.3 Driver missing connectorType
    const d3 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Three',
        email: 'd3@test.com',
        mobile: '+919876543203',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Nexon EV'
      })
    });
    assert(
      d3.status === 400 && d3.data?.message?.includes('Charging connector type is required'),
      'Driver missing connectorType is rejected with HTTP 400 Bad Request'
    );

    // 1.4 Driver unsupported connectorType
    const d4 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Four',
        email: 'd4@test.com',
        mobile: '+919876543204',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'SUPER_WARP_PLUG'
      })
    });
    assert(
      d4.status === 400 && d4.data?.message?.includes("Invalid connector type 'SUPER_WARP_PLUG'"),
      'Driver unsupported connectorType is rejected with HTTP 400 Bad Request'
    );

    // 1.5 Valid Driver registration succeeds and auto-creates linked vehicle
    const dValid = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Priya Driver',
        email: 'priya.driver@test.com',
        mobile: '+91 98765-43210',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    assert(
      dValid.status === 201 && dValid.data?.data?.user?.role === 'driver',
      'Valid Driver registration succeeds with HTTP 201 Created'
    );

    const createdDriverId = dValid.data?.data?.user?._id;
    const linkedVehicle = await Vehicle.findOne({ user: createdDriverId });
    assert(
      linkedVehicle && linkedVehicle.make === 'Tata' && linkedVehicle.connectorType === 'CCS2',
      'Primary vehicle auto-created and correctly linked to Driver user ID'
    );

    console.log('\n[TEST GROUP 2: Host Registration Role Validation]');

    // 2.1 Host missing chargerLocation
    const h1 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host One',
        email: 'h1@test.com',
        mobile: '+919876543211',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        availableConnectors: ['TYPE_2']
      })
    });
    assert(
      h1.status === 400 && h1.data?.message?.includes('Charger location is required'),
      'Host missing chargerLocation is rejected with HTTP 400 Bad Request'
    );

    // 2.2 Host empty availableConnectors array
    const h2 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Two',
        email: 'h2@test.com',
        mobile: '+919876543212',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Sector 62, Noida',
        availableConnectors: []
      })
    });
    assert(
      h2.status === 400 && h2.data?.message?.includes('Please select at least one supported connector'),
      'Host empty availableConnectors is rejected with HTTP 400 Bad Request'
    );

    // 2.3 Host unsupported availableConnectors item
    const h3 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Three',
        email: 'h3@test.com',
        mobile: '+919876543213',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Sector 62, Noida',
        availableConnectors: ['TYPE_2', 'FAKE_PLUG']
      })
    });
    assert(
      h3.status === 400 && h3.data?.message?.includes("Invalid connector type 'FAKE_PLUG'"),
      'Host with unsupported connector item is rejected with HTTP 400 Bad Request'
    );

    // 2.4 Valid Host registration succeeds and preserves location/connectors profile
    const hValid = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Vikram Host',
        email: 'vikram.host@test.com',
        mobile: '+91 98112-23344',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'host',
        chargerLocation: 'Sector 62, Noida',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    assert(
      hValid.status === 201 && hValid.data?.data?.user?.role === 'host',
      'Valid Host registration succeeds with HTTP 201 Created'
    );

    const createdHost = await User.findOne({ email: 'vikram.host@test.com' });
    assert(
      createdHost && createdHost.hostLocation === 'Sector 62, Noida' && createdHost.hostConnectors.includes('CCS2'),
      'Host profile stores chargerLocation and availableConnectors without publishing incomplete charger'
    );

    console.log('\n[TEST GROUP 3: Mobile Number Normalization & Uniqueness]');

    // 3.1 Verify canonical format of stored Driver number (+91 98765-43210 -> +919876543210)
    const storedDriver = await User.findById(createdDriverId);
    assert(
      storedDriver.mobile === '+919876543210',
      'Mobile with spaces and hyphens normalized to canonical form (+919876543210)'
    );

    // 3.2 Duplicate check: Try registering with different formatting of same number: "+91 (987) 654-3210"
    const dupMobileRes = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Duplicate Phone User',
        email: 'different.email@test.com',
        mobile: '+91 (987) 654-3210',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'MG Comet',
        connectorType: 'TYPE_2'
      })
    });
    assert(
      dupMobileRes.status === 409 && dupMobileRes.data?.message?.includes('already exists'),
      'Duplicate phone number with alternate formatting is detected and rejected with HTTP 409 Conflict'
    );

    // 3.3 Reject malformed mobile with letters
    const malformedPhone1 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Bad Phone',
        email: 'badphone1@test.com',
        mobile: '98765abc321',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'MG Comet',
        connectorType: 'TYPE_2'
      })
    });
    assert(
      malformedPhone1.status === 400 && malformedPhone1.data?.message?.includes('invalid characters'),
      'Mobile with letters rejected with HTTP 400 Bad Request'
    );

    // 3.4 Reject mobile with too few digits
    const malformedPhone2 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Short Phone',
        email: 'badphone2@test.com',
        mobile: '12345',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'driver',
        vehicleName: 'MG Comet',
        connectorType: 'TYPE_2'
      })
    });
    assert(
      malformedPhone2.status === 400 && malformedPhone2.data?.message?.includes('between 7 and 15 digits'),
      'Short mobile (<7 digits) rejected with HTTP 400 Bad Request'
    );

    console.log('\n[TEST GROUP 4: Public Admin Registration Protection]');

    // 4.1 Public registration attempting admin role
    const adminTry = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Sneaky Admin',
        email: 'sneaky@test.com',
        mobile: '+919999988888',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        role: 'admin'
      })
    });
    assert(
      adminTry.status === 403 && adminTry.data?.message?.includes('Admin registration is not allowed'),
      'Public Admin registration rejected with HTTP 403 Forbidden'
    );

    console.log('\n====================================================');
    console.log('ALL STEP 2 VALIDATION & NORMALIZATION TESTS PASSED! ');
    console.log('====================================================\n');

  } finally {
    server.close();
    await mongoose.connection.close();
    await mongod.stop();
  }
}

runAudit().catch((err) => {
  console.error('Audit failed with error:', err);
  process.exit(1);
});
