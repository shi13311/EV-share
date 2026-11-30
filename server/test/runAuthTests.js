import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { seedAdminUser } from '../src/scripts/seedAdmin.js';
import { config } from '../src/config/env.js';

let mongod;
let server;
let baseUrl;

const runTests = async () => {
  console.log('====================================================');
  console.log('STARTING EV-SHARE MODULE 2 VERIFICATION TEST SUITE');
  console.log('====================================================\n');

  // 1. Initialize MongoDB in-memory instance for testing
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  console.log('[Setup] In-memory MongoDB connected cleanly at:', uri);

  // 2. Start server on an ephemeral port
  const TEST_PORT = 5055;
  server = app.listen(TEST_PORT);
  baseUrl = `http://localhost:${TEST_PORT}/api`;
  console.log(`[Setup] Test Express API server listening on ${baseUrl}\n`);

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

  // Helper for requests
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
    } catch (e) {
      // not json
    }
    return { status, data, cookies, headers: res.headers };
  };

  try {
    // ----------------------------------------------------
    // TEST 1: Register valid Driver
    // ----------------------------------------------------
    const driverPayload = {
      name: 'John Driver',
      email: 'driver@example.com',
      mobile: '+1234567890',
      password: 'Password@123',
      confirmPassword: 'Password@123',
      role: 'driver',
      vehicleName: 'Tata Nexon EV',
      connectorType: 'CCS2'
    };
    const t1 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(driverPayload)
    });
    assert(
      t1.status === 201 &&
      t1.data?.success === true &&
      t1.data?.data?.user?.role === 'driver' &&
      !t1.data?.data?.user?.password &&
      t1.cookies && t1.cookies.includes('ev_token='),
      'Register valid Driver: Account created with HttpOnly cookie, password excluded'
    );

    // ----------------------------------------------------
    // TEST 2: Register valid Host
    // ----------------------------------------------------
    const hostPayload = {
      name: 'Sarah Host',
      email: 'host@example.com',
      mobile: '+1987654321',
      password: 'Password@123',
      confirmPassword: 'Password@123',
      role: 'host',
      chargerLocation: 'Green Park, New Delhi',
      availableConnectors: ['TYPE_2', 'CCS2']
    };
    const t2 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(hostPayload)
    });
    assert(
      t2.status === 201 &&
      t2.data?.success === true &&
      t2.data?.data?.user?.role === 'host' &&
      !t2.data?.data?.user?.password,
      'Register valid Host: Account created with role host'
    );

    // ----------------------------------------------------
    // TEST 3: Try registering Admin from public registration
    // ----------------------------------------------------
    const adminPayload = {
      name: 'Fake Admin',
      email: 'fakeadmin@example.com',
      mobile: '+1122334455',
      password: 'Password@123',
      confirmPassword: 'Password@123',
      role: 'admin'
    };
    const t3 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(adminPayload)
    });
    assert(
      t3.status === 403 &&
      t3.data?.success === false &&
      t3.data?.message?.includes('Admin registration is not allowed'),
      'Try registering Admin from public API: Rejected with HTTP 403'
    );

    // ----------------------------------------------------
    // TEST 4: Register same email twice
    // ----------------------------------------------------
    const t4 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(driverPayload)
    });
    assert(
      t4.status === 409 &&
      t4.data?.success === false &&
      t4.data?.message?.includes('already exists'),
      'Register same email twice: Rejected with HTTP 409 Conflict'
    );

    // ----------------------------------------------------
    // TEST 5: Register weak password
    // ----------------------------------------------------
    const weakPasswordPayload = {
      name: 'Weak Pass User',
      email: 'weak@example.com',
      mobile: '+1555666777',
      password: 'weak',
      confirmPassword: 'weak',
      role: 'driver',
      vehicleName: 'Tata Nexon EV',
      connectorType: 'CCS2'
    };
    const t5 = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(weakPasswordPayload)
    });
    assert(
      t5.status === 400 &&
      t5.data?.success === false &&
      t5.data?.message?.includes('Password must be at least 8 characters'),
      'Register weak password: Rejected with HTTP 400'
    );

    // ----------------------------------------------------
    // TEST 6: Login with correct credentials
    // ----------------------------------------------------
    const t6 = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'driver@example.com',
        password: 'Password@123'
      })
    });
    const driverCookie = t6.cookies?.split(';')[0];
    const driverToken = t6.data?.data?.token;
    assert(
      t6.status === 200 &&
      t6.data?.success === true &&
      t6.data?.data?.user?.role === 'driver' &&
      driverToken &&
      driverCookie?.includes('ev_token='),
      'Login with correct credentials: Success, JWT cookie issued'
    );

    // ----------------------------------------------------
    // TEST 7: Login with incorrect password
    // ----------------------------------------------------
    const t7 = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'driver@example.com',
        password: 'WrongPassword@999'
      })
    });
    assert(
      t7.status === 401 &&
      t7.data?.success === false &&
      t7.data?.message === 'Invalid email or password',
      'Login with incorrect password: Generic 401 rejection (prevents credential harvesting)'
    );

    // ----------------------------------------------------
    // TEST 8: Login with non-existing account
    // ----------------------------------------------------
    const t8 = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'nonexistent@example.com',
        password: 'Password@123'
      })
    });
    assert(
      t8.status === 401 &&
      t8.data?.success === false &&
      t8.data?.message === 'Invalid email or password',
      'Login with non-existing account: Generic 401 rejection'
    );

    // ----------------------------------------------------
    // TEST 9: Login with suspended account
    // ----------------------------------------------------
    await User.create({
      name: 'Suspended User',
      email: 'suspended@example.com',
      mobile: '+1888999000',
      password: 'Password@123',
      role: 'driver',
      status: 'suspended'
    });
    const t9 = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'suspended@example.com',
        password: 'Password@123'
      })
    });
    assert(
      t9.status === 403 &&
      t9.data?.success === false &&
      t9.data?.message?.includes('Your account has been suspended'),
      'Login with suspended account: HTTP 403 with suspension notice'
    );

    // ----------------------------------------------------
    // TEST 10: Access protected API without authentication
    // ----------------------------------------------------
    const t10 = await request('/auth/me');
    assert(
      t10.status === 401 &&
      t10.data?.success === false &&
      t10.data?.message?.includes('Authentication required'),
      'Access protected API without authentication: Rejected with HTTP 401'
    );

    // ----------------------------------------------------
    // TEST 11: Driver attempts Admin-protected API
    // ----------------------------------------------------
    const t11 = await request('/auth/role-test/admin', {
      headers: {
        Cookie: driverCookie
      }
    });
    assert(
      t11.status === 403 &&
      t11.data?.success === false &&
      t11.data?.message?.includes('Access forbidden'),
      'Driver attempts Admin-protected API: Rejected with HTTP 403 Forbidden'
    );

    // ----------------------------------------------------
    // TEST 12: Host attempts Driver-only API
    // ----------------------------------------------------
    // First login as Host to get host cookie
    const hostLoginRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'host@example.com',
        password: 'Password@123'
      })
    });
    const hostCookie = hostLoginRes.cookies?.split(';')[0];

    const t12 = await request('/auth/role-test/driver', {
      headers: {
        Cookie: hostCookie
      }
    });
    assert(
      t12.status === 403 &&
      t12.data?.success === false &&
      t12.data?.message?.includes('Access forbidden'),
      'Host attempts Driver-only API: Rejected with HTTP 403 Forbidden'
    );

    // ----------------------------------------------------
    // TEST 13: Admin creation via seed script and normal login
    // ----------------------------------------------------
    await seedAdminUser();
    const adminLoginRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: config.admin.email,
        password: config.admin.password
      })
    });
    const adminCookie = adminLoginRes.cookies?.split(';')[0];
    const adminTestRes = await request('/auth/role-test/admin', {
      headers: {
        Cookie: adminCookie
      }
    });
    assert(
      adminLoginRes.status === 200 &&
      adminLoginRes.data?.data?.user?.role === 'admin' &&
      adminTestRes.status === 200 &&
      adminTestRes.data?.success === true,
      'Admin logs in normally: Role recognized as admin, authorized for Admin API'
    );

    // ----------------------------------------------------
    // TEST 14: Refresh browser simulation (GET /api/auth/me with Cookie)
    // ----------------------------------------------------
    const t14 = await request('/auth/me', {
      headers: {
        Cookie: driverCookie
      }
    });
    assert(
      t14.status === 200 &&
      t14.data?.success === true &&
      t14.data?.data?.user?.email === 'driver@example.com' &&
      t14.data?.data?.user?.role === 'driver',
      'Refresh browser while authenticated: Session restored via GET /api/auth/me'
    );

    // ----------------------------------------------------
    // TEST 15: Logout clears authentication cookie
    // ----------------------------------------------------
    const t15 = await request('/auth/logout', {
      method: 'POST',
      headers: {
        Cookie: driverCookie
      }
    });
    const clearedCookie = t15.cookies;
    assert(
      t15.status === 200 &&
      t15.data?.success === true &&
      (clearedCookie.includes('ev_token=;') || clearedCookie.includes('Max-Age=0') || clearedCookie.includes('Expires=Thu, 01 Jan 1970')),
      'Logout: Successfully cleared HttpOnly cookie'
    );

    // ----------------------------------------------------
    // TEST 16: Access protected route after logout (no valid cookie)
    // ----------------------------------------------------
    const t16 = await request('/auth/me');
    assert(
      t16.status === 401 &&
      t16.data?.success === false,
      'After logout, access protected route: Rejected with HTTP 401 (redirects to login in frontend)'
    );

  } catch (err) {
    console.error('Test execution error:', err);
    process.exitCode = 1;
  } finally {
    console.log('\n====================================================');
    console.log(`TEST SUITE FINISHED: ${testPassed} / ${testTotal} TESTS PASSED`);
    console.log('====================================================\n');

    server.close();
    await mongoose.connection.close();
    await mongod.stop();
    process.exit(process.exitCode || 0);
  }
};

runTests();
