import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import http from 'http';
import app from '../src/app.js';
import { User, Charger, Booking, Payment, Notification } from '../src/models/index.js';
import { createRateLimiter } from '../src/middleware/rateLimiter.middleware.js';
import { sanitizeNoSql } from '../src/middleware/sanitizeNoSql.middleware.js';
import { config } from '../src/config/env.js';

let mongoServer;
let server;
let baseUrl;

const runTests = async () => {
  console.log('--- STARTING MODULE 12 TEST SUITE: PRODUCTION HARDENING & SECURITY ---');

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

  const assert = (condition, testName) => {
    total++;
    if (condition) {
      console.log(`  ✓ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ [FAIL] ${testName}`);
    }
  };

  try {
    // Helper to register & login a user
    let userIdx = 0;
    const createTestUser = async (role = 'driver') => {
      userIdx++;
      const email = `testuser_${userIdx}@evshare.com`;
      const password = 'Password123!';
      const registrationRole = role === 'admin' ? 'driver' : role;
      const regRes = await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `User ${userIdx}`,
          email,
          mobile: `+9198765432${userIdx.toString().padStart(2, '0')}`,
          password,
          confirmPassword: password,
          role: registrationRole,
          vehicleName: 'Tata Nexon EV',
          connectorType: 'CCS2'
        })
      });
      const regData = await regRes.json();
      const userId = (regData.data.user._id || regData.data.user.id).toString();

      if (role === 'admin' && userId) {
        await User.findByIdAndUpdate(userId, { role: 'admin' });
      }

      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const cookie = loginRes.headers.get('set-cookie');
      return { id: userId, cookie, email };
    };

    console.log('\n[TEST GROUP 1: NoSQL Injection Defense]');
    // 1.1 Direct unit verification of sanitizeNoSql middleware
    const mockReq = {
      body: { username: 'test', password: { $gt: '' }, nested: { $ne: null, valid: 'safe' } },
      query: { filter: { $where: 'sleep(1000)' }, search: 'normal' },
      params: { id: '6ac50e1dbf57abbcc308f7ae', 'hack.field': 'bad' }
    };
    sanitizeNoSql(mockReq, {}, () => {});
    assert(mockReq.body.password.$gt === undefined, 'Stripped $gt operator from request body');
    assert(mockReq.body.nested.$ne === undefined && mockReq.body.nested.valid === 'safe', 'Stripped nested $ne operator while preserving safe keys');
    assert(mockReq.query.filter.$where === undefined && mockReq.query.search === 'normal', 'Stripped query $where operator');
    assert(mockReq.params['hack.field'] === undefined, 'Stripped dot notation injection from parameters');

    // 1.2 Integration test: Attempt login using NoSQL injection payload
    const injectionLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: { $gt: '' },
        password: { $gt: '' }
      })
    });
    assert(injectionLoginRes.status === 400 || injectionLoginRes.status === 401, 'NoSQL injection attack in login body safely rejected');

    console.log('\n[TEST GROUP 2: CSRF & Origin Defense]');
    const testUser = await createTestUser('driver');

    // 2.1 State-changing request with unauthorized Origin header is rejected
    const csrfAttackRes = await fetch(`${baseUrl}/users/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: testUser.cookie,
        Origin: 'https://malicious-ev-phish.com'
      },
      body: JSON.stringify({ name: 'Hacked Name' })
    });
    assert(csrfAttackRes.status === 403, 'Cross-origin request with unauthorized Origin header is blocked (403 Forbidden)');

    // 2.2 State-changing request with authorized Origin header is allowed
    const validOriginRes = await fetch(`${baseUrl}/users/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: testUser.cookie,
        Origin: config.clientUrl
      },
      body: JSON.stringify({ name: 'Legitimate Name' })
    });
    assert(validOriginRes.status === 200, 'Legitimate request with allowed Origin header succeeds');

    // 2.3 Webhook endpoint is exempt from cookie CSRF checks (authenticated via HMAC)
    const webhookRes = await fetch(`${baseUrl}/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://api.razorpay.com'
      },
      body: JSON.stringify({ event: 'dummy' })
    });
    // Should fail signature check (400) rather than being blocked by CSRF (403)
    assert(webhookRes.status === 400, 'Webhook bypasses cookie CSRF to reach cryptographic HMAC signature verification');

    console.log('\n[TEST GROUP 3: Security Headers (Helmet)]');
    const headersRes = await fetch(`${baseUrl}/health`);
    assert(headersRes.headers.get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options: nosniff header present');
    assert(headersRes.headers.get('content-security-policy') !== null, 'Content-Security-Policy header present');

    console.log('\n[TEST GROUP 4: Health Check Security]');
    const healthData = await headersRes.json();
    assert(healthData.success === true && healthData.services?.api === 'up', 'Health endpoint reports api up status');
    assert(healthData.connectionString === undefined && healthData.uri === undefined, 'Health endpoint does NOT expose connection strings or credentials');

    console.log('\n[TEST GROUP 5: Rate Limiting & Memory Fallback]');
    // Test custom mini rate limiter
    const miniLimiter = createRateLimiter({
      windowMs: 1000,
      max: 2,
      message: 'Rate limit test exceeded',
      keyPrefix: 'test-lim'
    });

    let mockReqHits = 0;
    const testReq = { ip: '192.168.1.100', headers: { 'x-test-rate-limit': 'true' }, socket: {} };
    let finalStatus = 200;
    const mockRes = {
      setHeader: () => {},
      status: (code) => {
        finalStatus = code;
        return { json: () => {} };
      }
    };

    // First request
    await miniLimiter(testReq, mockRes, () => { mockReqHits++; });
    // Second request
    await miniLimiter(testReq, mockRes, () => { mockReqHits++; });
    // Third request (exceeds max 2)
    await miniLimiter(testReq, mockRes, () => { mockReqHits++; });

    assert(mockReqHits === 2, 'Rate limiter permitted exact max allowed requests');
    assert(finalStatus === 429, 'Rate limiter returned HTTP 429 Too Many Requests on threshold breach');

    console.log('\n[TEST GROUP 6: Database Data Integrity & Cascade Cleanliness]');
    // Check that required unique indexes exist on models
    const userEmailIndex = User.schema.indexes().find((idx) => idx[0].email);
    assert(userEmailIndex !== undefined, 'User model enforces email index');

    const bookingOverlapIndex = Booking.schema.indexes().find((idx) => idx[0].charger && idx[0].status && idx[0].startAt && idx[0].endAt);
    assert(bookingOverlapIndex !== undefined, 'Booking model enforces compound overlap index (charger + status + startAt + endAt)');

    console.log('\n========================================');
    console.log(`MODULE 12 TESTS COMPLETE: ${passed}/${total} PASSED`);
    console.log('========================================\n');

    if (passed === total) {
      console.log('ALL MODULE 12 PRODUCTION HARDENING TESTS PASSED!');
    } else {
      console.error(`FAILED: ${total - passed} tests failed.`);
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Unhandled error during test run:', err);
    process.exitCode = 1;
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  }
};

runTests();
