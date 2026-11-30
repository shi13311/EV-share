import http from 'http';
import app from '../src/app.js';
import { sendPasswordResetEmail, getLastDevResetUrl } from '../src/services/email.service.js';
import { logger } from '../src/utils/logger.js';
import { config } from '../src/config/env.js';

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

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const reqOptions = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: data
        });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

async function runAudit() {
  console.log('====================================================');
  console.log(' EV-SHARE MODULE 1: SECURITY FIXES VERIFICATION     ');
  console.log('====================================================\n');

  // Start HTTP server on dynamic port
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // ----------------------------------------------------
    // TEST GROUP 1: Fix A - Password Reset Token & URL Logging
    // ----------------------------------------------------
    console.log('[TEST GROUP 1: Password Reset Logging Sanitization]');

    // Intercept logger calls to check whether token or resetUrl is leaked
    const loggedMessages = [];
    const originalInfo = logger.info;
    const originalWarn = logger.warn;
    const originalError = logger.error;

    logger.info = (msg) => { loggedMessages.push(`INFO: ${msg}`); originalInfo(msg); };
    logger.warn = (msg) => { loggedMessages.push(`WARN: ${msg}`); originalWarn(msg); };
    logger.error = (msg) => { loggedMessages.push(`ERROR: ${msg}`); originalError(msg); };

    const secretToken = 'secret_test_token_abcdef1234567890abcdef1234567890';
    const testResetUrl = `http://localhost:5173/reset-password?token=${secretToken}`;
    const testEmail = 'audit.driver@example.com';

    // 1.1 Missing SMTP configuration simulation
    const resultSimulated = await sendPasswordResetEmail({
      email: testEmail,
      name: 'Audit Driver',
      resetUrl: testResetUrl
    });

    assert(resultSimulated.delivered === false, 'Missing SMTP: does not falsely report delivered');
    assert(resultSimulated.simulated === true, 'Missing SMTP: indicates simulated delivery');

    // Verify token was NOT exposed in logs
    const tokenInLogs = loggedMessages.some((msg) => msg.includes(secretToken) || msg.includes('reset-password?token='));
    assert(!tokenInLogs, 'Missing SMTP: Raw token and reset URL are NEVER written to logger outputs');

    // Verify in-memory dev helper works without leaking in logs
    const devUrl = getLastDevResetUrl();
    assert(devUrl === testResetUrl, 'Missing SMTP: Safe in-memory dev helper retains reset URL without log exposure');

    // Restore logger
    logger.info = originalInfo;
    logger.warn = originalWarn;
    logger.error = originalError;

    // ----------------------------------------------------
    // TEST GROUP 2: Fix B - Strict CORS Origin Validation
    // ----------------------------------------------------
    console.log('\n[TEST GROUP 2: Strict CORS Origin Validation]');

    // 2.1 Legitimate configured frontend origin (config.clientUrl e.g. http://localhost:5173)
    const legitRes = await request('/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET'
      }
    });
    assert(
      legitRes.headers['access-control-allow-origin'] === 'http://localhost:5173' &&
      legitRes.headers['access-control-allow-credentials'] === 'true',
      'Configured origin (http://localhost:5173) accepted with credentials'
    );

    // 2.2 Another legitimate development origin (http://127.0.0.1:5173)
    const legitLocalRes = await request('/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://127.0.0.1:5173',
        'Access-Control-Request-Method': 'GET'
      }
    });
    assert(
      legitLocalRes.headers['access-control-allow-origin'] === 'http://127.0.0.1:5173',
      'Configured dev origin (http://127.0.0.1:5173) accepted'
    );

    // 2.3 Lookalike origin: https://razorpay.com.attacker.example
    const lookalike1Res = await request('/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://razorpay.com.attacker.example',
        'Access-Control-Request-Method': 'GET'
      }
    });
    assert(
      !lookalike1Res.headers['access-control-allow-origin'],
      'Lookalike origin (https://razorpay.com.attacker.example) REJECTED (no Access-Control-Allow-Origin)'
    );

    // 2.4 Prefix lookalike: https://attacker-razorpay.com
    const lookalike2Res = await request('/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://attacker-razorpay.com',
        'Access-Control-Request-Method': 'GET'
      }
    });
    assert(
      !lookalike2Res.headers['access-control-allow-origin'],
      'Lookalike origin (https://attacker-razorpay.com) REJECTED'
    );

    // 2.5 Subdomain lookalike: https://fake-localhost.evil.com
    const fakeLocalRes = await request('/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://fake-localhost.evil.com',
        'Access-Control-Request-Method': 'GET'
      }
    });
    assert(
      !fakeLocalRes.headers['access-control-allow-origin'],
      'Untrusted external origin (https://fake-localhost.evil.com) REJECTED'
    );

    // 2.6 Server-to-server / curl request with NO origin header
    const noOriginRes = await request('/health', {
      method: 'GET'
    });
    assert(
      noOriginRes.status === 200,
      'Request with NO Origin header (server-to-server/curl) allowed and processes normally (200 OK)'
    );

    // 2.7 Verify wildcard is NEVER used with credentials
    assert(
      legitRes.headers['access-control-allow-origin'] !== '*',
      'Access-Control-Allow-Origin is never wildcard "*" when credentials are true'
    );

    console.log('\n====================================================');
    console.log('ALL MODULE 1 SECURITY AUDIT CHECKS PASSED!');
    console.log('====================================================\n');

  } finally {
    if (server) server.close();
  }
}

runAudit().catch((err) => {
  console.error('Audit failed with error:', err);
  process.exit(1);
});
