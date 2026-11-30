import mongoose from 'mongoose';
import { User } from '../src/models/user.model.js';
import { Vehicle } from '../src/models/vehicle.model.js';
import { Charger } from '../src/models/charger.model.js';
import Booking from '../src/models/booking.model.js';
import http from 'http';

const API_BASE = 'http://localhost:5000/api';

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_BASE + path);
    const reqOptions = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    console.error(`✗ [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✓ [PASS] ${message}`);
}

async function runRoleRegistrationAudit() {
  console.log('====================================================');
  console.log('  ROLE-BASED REGISTRATION & REDIRECTS AUDIT SUITE   ');
  console.log('====================================================');

  await mongoose.connect('mongodb://localhost:27017/ev_share');

  const stamp = Date.now();
  const driverEmail = `testdriver_${stamp}@evshare.test`;
  const hostEmail = `testhost_${stamp}@evshare.test`;
  const adminEmail = `testadmin_${stamp}@evshare.test`;
  const driverMobile = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
  const hostMobile = `97${Math.floor(10000000 + Math.random() * 90000000)}`;
  const adminMobile = `96${Math.floor(10000000 + Math.random() * 90000000)}`;

  // 1. Driver registration with vehicle details
  console.log('\n--- SCENARIO 1 & 2: Driver Registration & Auto Vehicle Creation ---');
  const driverRegRes = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Priya Sharma',
      mobile: driverMobile,
      email: driverEmail,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      role: 'driver',
      vehicleName: 'Tata Nexon EV',
      connectorType: 'CCS2'
    }
  });

  if (driverRegRes.status !== 201) {
    console.error('Driver reg error:', driverRegRes.status, driverRegRes.data);
  }
  assert(driverRegRes.status === 201, 'Driver registration returns 201 Created');
  assert(driverRegRes.data?.data?.user?.role === 'driver', 'Driver user created with role="driver"');
  const driverId = driverRegRes.data?.data?.user?._id;
  const driverCookies = driverRegRes.headers['set-cookie']?.join('; ') || '';

  // Verify Vehicle created in DB
  const driverVehicle = await Vehicle.findOne({ user: driverId });
  assert(!!driverVehicle, 'Vehicle automatically created in database for driver');
  assert(driverVehicle.make === 'Tata' && driverVehicle.model === 'Nexon EV', 'Vehicle make and model correctly extracted');
  assert(driverVehicle.connectorType === 'CCS2', 'Vehicle connectorType matches selection');
  assert(driverVehicle.batteryCapacity === 50, 'Vehicle defaults batteryCapacity to 50 kWh');
  assert(driverVehicle.registrationNumber.startsWith('EV-'), 'Vehicle auto-generates plate number');

  // 2. Host registration with host location and connector preferences
  console.log('\n--- SCENARIO 3 & 4: Host Registration & Preferences Persistence ---');
  const hostRegRes = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Vikram Patel',
      mobile: hostMobile,
      email: hostEmail,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      role: 'host',
      chargerLocation: 'Sector 62, Noida',
      availableConnectors: ['CCS2', 'TYPE_2']
    }
  });

  assert(hostRegRes.status === 201, 'Host registration returns 201 Created');
  assert(hostRegRes.data?.data?.user?.role === 'host', 'Host user created with role="host"');
  const hostId = hostRegRes.data?.data?.user?._id;

  const hostUser = await User.findById(hostId);
  assert(hostUser.hostLocation === 'Sector 62, Noida', 'Host location stored on user profile');
  assert(Array.isArray(hostUser.hostConnectors) && hostUser.hostConnectors.includes('CCS2'), 'Host connectors stored on user profile');

  // Verify host has no chargers yet (empty state condition)
  const hostChargersCount = await Charger.countDocuments({ hostId });
  assert(hostChargersCount === 0, 'New host starts with zero chargers (triggers empty state with "Add Your First Charger")');

  // 3. Security: Block public registration of admin role
  console.log('\n--- SCENARIO 5: Block Public Admin Registration ---');
  const adminRegRes = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Malicious Admin',
      mobile: adminMobile,
      email: adminEmail,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      role: 'admin'
    }
  });
  assert(adminRegRes.status === 403, 'Public registration rejects admin role with HTTP 403 Forbidden');

  // 4. Role-based Login Redirection Verification (Response payload check)
  console.log('\n--- SCENARIO 6, 7 & 8: Role verification on Login ---');
  const driverLoginRes = await request('/auth/login', {
    method: 'POST',
    body: { email: driverEmail, password: 'Password123!' }
  });
  assert(driverLoginRes.status === 200, 'Driver login successful');
  assert(driverLoginRes.data?.data?.user?.role === 'driver', 'Driver login returns role="driver" (frontend redirects to /driver/chargers)');

  const hostLoginRes = await request('/auth/login', {
    method: 'POST',
    body: { email: hostEmail, password: 'Password123!' }
  });
  assert(hostLoginRes.status === 200, 'Host login successful');
  assert(hostLoginRes.data?.data?.user?.role === 'host', 'Host login returns role="host" (frontend redirects to /host/chargers)');

  // 5. Driver adds vehicle with minimal inputs (Name and Connector only)
  console.log('\n--- SCENARIO 14: Add Vehicle with only Name & Connector ---');
  const minVehicleRes = await request('/vehicles', {
    method: 'POST',
    headers: { Cookie: driverCookies },
    body: {
      vehicleName: 'MG Comet',
      connectorType: 'TYPE_2'
    }
  });
  assert(minVehicleRes.status === 201, 'Vehicle added with only vehicleName and connectorType');
  assert(minVehicleRes.data?.data?.vehicle?.make === 'MG', 'Vehicle make parsed as MG');
  assert(minVehicleRes.data?.data?.vehicle?.batteryCapacity === 50, 'Battery capacity defaulted to 50');

  // 6. Unauthenticated protected routes check
  console.log('\n--- SCENARIO 16: Route Security Checks ---');
  const unauthVehicles = await request('/vehicles');
  assert(unauthVehicles.status === 401, 'Unauthenticated access to /vehicles returns 401');
  const unauthBookings = await request('/bookings/my');
  assert(unauthBookings.status === 401, 'Unauthenticated access to /bookings/my returns 401');

  console.log('\n====================================================');
  console.log('ALL ROLE-BASED REGISTRATION & REDIRECT TESTS PASSED!');
  console.log('====================================================');

  await mongoose.disconnect();
}

runRoleRegistrationAudit().catch((err) => {
  console.error('Audit failed with error:', err);
  process.exit(1);
});
