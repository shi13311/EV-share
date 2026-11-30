process.env.NODE_ENV = 'test';

import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import crypto from 'crypto';
import app from '../src/app.js';
import { User } from '../src/models/user.model.js';

let mongod;
let server;
let baseUrl;

const runTests = async () => {
  console.log('====================================================');
  console.log('STARTING EV-SHARE FORGOT & RESET PASSWORD TEST SUITE');
  console.log('====================================================\n');

  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  console.log('[Setup] In-memory MongoDB connected cleanly at:', uri);

  const TEST_PORT = 5066;
  server = app.listen(TEST_PORT);
  baseUrl = `http://localhost:${TEST_PORT}/api`;
  console.log(`[Setup] Test Express API server listening on ${baseUrl}\n`);

  let testPassed = 0;
  let testTotal = 0;

  const assert = (condition, description, diagnostic) => {
    testTotal++;
    if (condition) {
      console.log(`✓ [PASS] TEST ${testTotal}: ${description}`);
      testPassed++;
    } else {
      console.error(`✗ [FAIL] TEST ${testTotal}: ${description}`);
      if (diagnostic) console.error('  Diagnostic:', diagnostic);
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
    } catch {
      // not json
    }
    return { status, data, cookies, headers: res.headers };
  };

  try {
    // 1. Create a test driver user
    const originalPassword = 'OldPassword@2026';
    const testUser = await User.create({
      name: 'Reset Test Driver',
      email: 'driver.reset@example.com',
      mobile: '+919876543210',
      password: originalPassword,
      role: 'driver',
      status: 'active'
    });

    console.log(`[Setup] Test user created: ${testUser.email}\n`);

    // TEST 1: Forgot password rejects empty email
    {
      const res = await request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: '' })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('valid email address is required'),
        'Forgot password rejects empty email with 400 Bad Request'
      );
    }

    // TEST 2: Forgot password rejects malformed email
    {
      const res = await request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'notanemail' })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('valid email address is required'),
        'Forgot password rejects malformed email with 400 Bad Request'
      );
    }

    // TEST 3: Forgot password returns generic response when email does NOT exist
    {
      const res = await request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'nonexistent@example.com' })
      });
      assert(
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.message?.includes('If an account exists with this email'),
        'Non-existent email receives generic success message without leaking account status'
      );
    }

    // TEST 4: Forgot password returns generic response when email DOES exist
    let capturedRawToken = null;
    {
      const res = await request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com' })
      });
      assert(
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.message?.includes('If an account exists with this email'),
        'Registered email receives identical generic success response'
      );

      // Verify database state: OTP hash, expiration, and cooldown
      const dbUser = await User.findOne({ email: 'driver.reset@example.com' }).select(
        '+passwordResetOtp +passwordResetToken'
      );
      assert(
        Boolean(dbUser.passwordResetOtp) &&
          dbUser.passwordResetOtp.length === 64 &&
          dbUser.passwordResetOtpExpires > new Date() &&
          Boolean(dbUser.passwordResetCooldown),
        'Hashed 6-digit OTP (64 hex characters) and future expiration stored in MongoDB'
      );
    }

    // TEST 5: Rapid consecutive forgot-password request is rejected by 60s cooldown
    {
      const res = await request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com' })
      });
      assert(
        res.status === 429 && res.data?.message?.includes('wait') && res.data?.message?.includes('seconds'),
        'Rapid consecutive forgot-password triggers 60-second cooldown (HTTP 429)'
      );
      // Reset cooldown on user for subsequent testing
      await User.updateOne({ email: 'driver.reset@example.com' }, { passwordResetCooldown: undefined });
    }

    // TEST 6: Verify OTP rejects missing fields and non-6-digit input
    {
      const res1 = await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: '', otp: '123456' })
      });
      const res2 = await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: '123' })
      });
      assert(
        res1.status === 400 && res2.status === 400,
        'Verify OTP validator rejects missing email or non-6-digit OTP',
        { res1Status: res1.status, res1Data: res1.data, res2Status: res2.status, res2Data: res2.data }
      );
    }

    // TEST 7: Verify OTP rejects incorrect code and tracks remaining attempts
    {
      const res = await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: '000000' })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('attempts remaining'),
        'Verify OTP rejects incorrect code and decrements remaining attempts',
        { status: res.status, data: res.data }
      );
    }

    // TEST 8: 5 consecutive failed OTP attempts locks out the OTP
    {
      // Already did 1 failed attempt in TEST 7, now send 4 more
      await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: '000001' })
      });
      await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: '000002' })
      });
      await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: '000003' })
      });
      const finalRes = await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: '000004' })
      });
      assert(
        finalRes.status === 429 && finalRes.data?.message?.includes('Maximum verification attempts exceeded'),
        '5 failed OTP verification attempts triggers lockout (HTTP 429)'
      );

      // Verify OTP is cleared after lockout
      const lockedUser = await User.findOne({ email: 'driver.reset@example.com' }).select('+passwordResetOtp');
      assert(!lockedUser.passwordResetOtp, 'OTP hash is cleared from database after reaching max attempts');
    }

    // TEST 9: Expired OTP is rejected
    {
      const expiredOtpRaw = '654321';
      const expiredOtpHashed = crypto.createHash('sha256').update(expiredOtpRaw).digest('hex');
      await User.updateOne(
        { email: 'driver.reset@example.com' },
        {
          passwordResetOtp: expiredOtpHashed,
          passwordResetOtpExpires: new Date(Date.now() - 1000), // 1 second ago
          passwordResetAttempts: 0
        }
      );
      const res = await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: expiredOtpRaw })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('expired'),
        'Expired OTP is rejected with HTTP 400'
      );
    }

    // TEST 10: Successful OTP verification returns single-use reset ticket
    let issuedResetTicket = null;
    {
      const validOtpRaw = '876543';
      const validOtpHashed = crypto.createHash('sha256').update(validOtpRaw).digest('hex');
      await User.updateOne(
        { email: 'driver.reset@example.com' },
        {
          passwordResetOtp: validOtpHashed,
          passwordResetOtpExpires: new Date(Date.now() + 10 * 60 * 1000),
          passwordResetAttempts: 0
        }
      );
      const res = await request('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: 'driver.reset@example.com', otp: validOtpRaw })
      });
      issuedResetTicket = res.data?.data?.resetTicket;
      assert(
        res.status === 200 &&
          res.data?.success === true &&
          Boolean(issuedResetTicket) &&
          issuedResetTicket.length === 64,
        'Successful OTP verification returns 64-char single-use reset ticket'
      );

      // Verify OTP is now cleared and resetTicket hash is stored in database
      const userWithTicket = await User.findOne({ email: 'driver.reset@example.com' }).select(
        '+passwordResetOtp +passwordResetToken'
      );
      assert(
        !userWithTicket.passwordResetOtp && Boolean(userWithTicket.passwordResetToken),
        'OTP cleared and reset ticket hash stored in MongoDB'
      );
    }

    // TEST 11: Reset password rejects missing token/resetTicket
    {
      const res = await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          password: 'NewPassword@2026',
          confirmPassword: 'NewPassword@2026'
        })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('Password reset token is required'),
        'Reset password rejects missing token with 400'
      );
    }

    // TEST 6: Reset password rejects password mismatch
    {
      const res = await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: 'dummytoken123',
          password: 'NewPassword@2026',
          confirmPassword: 'DifferentPassword@2026'
        })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('Passwords do not match'),
        'Reset password rejects mismatched passwords with 400'
      );
    }

    // TEST 7: Reset password rejects weak password
    {
      const res = await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: 'dummytoken123',
          password: 'weak',
          confirmPassword: 'weak'
        })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('at least 8 characters'),
        'Reset password enforces password complexity rules (length & characters)'
      );
    }

    // TEST 8: Reset password rejects invalid / forged token
    {
      const res = await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: 'forged_or_random_invalid_token_1234567890',
          password: 'NewPassword@2026!',
          confirmPassword: 'NewPassword@2026!'
        })
      });
      assert(
        res.status === 400 && res.data?.message?.includes('invalid or has expired'),
        'Reset password rejects invalid token with 400'
      );
    }

    // TEST 9: Reset password rejects expired token
    {
      const expiredRawToken = crypto.randomBytes(32).toString('hex');
      const expiredHashed = crypto.createHash('sha256').update(expiredRawToken).digest('hex');

      await User.updateOne(
        { email: 'driver.reset@example.com' },
        {
          passwordResetToken: expiredHashed,
          passwordResetExpires: new Date(Date.now() - 60000) // 1 minute in the past
        }
      );

      const res = await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: expiredRawToken,
          password: 'NewPassword@2026!',
          confirmPassword: 'NewPassword@2026!'
        })
      });

      assert(
        res.status === 400 && res.data?.message?.includes('invalid or has expired'),
        'Reset password rejects expired token with 400'
      );
    }

    // ----------------------------------------------------
    // PRE-RESET SESSION SETUP:
    // User logs in before reset with original password.
    // We obtain both an HttpOnly cookie and a Bearer token.
    // ----------------------------------------------------
    let preResetCookie = null;
    let preResetToken = null;
    {
      const loginRes = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'driver.reset@example.com',
          password: originalPassword
        })
      });
      preResetCookie = loginRes.cookies?.split(';')[0];
      preResetToken = loginRes.data?.data?.token;

      // Verify the pre-reset session works before reset
      const meCookie = await request('/auth/me', {
        headers: { Cookie: preResetCookie }
      });
      const meBearer = await request('/auth/me', {
        headers: { Authorization: `Bearer ${preResetToken}` }
      });

      assert(
        loginRes.status === 200 &&
          meCookie.status === 200 &&
          meBearer.status === 200 &&
          meCookie.data?.data?.user?.email === 'driver.reset@example.com',
        'User logs in and authenticates successfully before password reset (via cookie and Bearer)'
      );
    }

    // TEST 10: Failed reset attempts (invalid/expired) DO NOT revoke pre-reset session
    {
      const meStillValid = await request('/auth/me', {
        headers: { Cookie: preResetCookie }
      });
      assert(
        meStillValid.status === 200,
        'Failed/invalid/expired reset attempts did not revoke valid sessions or alter password'
      );
    }

    // TEST 11: Successful password reset with valid token
    const newPassword = 'NewSecretPassword@2026!';
    {
      // Generate a fresh valid reset token directly for testing
      const validRawToken = crypto.randomBytes(32).toString('hex');
      const validHashed = crypto.createHash('sha256').update(validRawToken).digest('hex');

      await User.updateOne(
        { email: 'driver.reset@example.com' },
        {
          passwordResetToken: validHashed,
          passwordResetExpires: new Date(Date.now() + 15 * 60 * 1000)
        }
      );

      const res = await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: validRawToken,
          password: newPassword,
          confirmPassword: newPassword
        })
      });

      assert(
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.message?.includes('Password has been reset successfully'),
        'Valid reset token successfully updates password and returns 200'
      );

      // Verify single-use: token must be cleared in database
      const dbUserAfter = await User.findOne({ email: 'driver.reset@example.com' }).select(
        '+passwordResetToken'
      );
      assert(
        !dbUserAfter.passwordResetToken && !dbUserAfter.passwordResetExpires,
        'Reset token and expiration cleared from MongoDB after single use'
      );

      // TEST 12: Reusing the same token is rejected
      const reuseRes = await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: validRawToken,
          password: 'YetAnotherPassword@2026!',
          confirmPassword: 'YetAnotherPassword@2026!'
        })
      });
      assert(
        reuseRes.status === 400 && reuseRes.data?.message?.includes('invalid or has expired'),
        'Reusing an already-consumed reset token is rejected with 400'
      );
    }

    // TEST 13: Previously issued session (Cookie) is now INVALIDATED
    {
      const res = await request('/auth/me', {
        headers: { Cookie: preResetCookie }
      });
      assert(
        res.status === 401 && res.data?.message?.includes('Session invalidated due to password change'),
        'Previously issued cookie session rejected with 401 after password reset'
      );
    }

    // TEST 14: Previously issued session (Bearer header) is now INVALIDATED
    {
      const res = await request('/auth/me', {
        headers: { Authorization: `Bearer ${preResetToken}` }
      });
      assert(
        res.status === 401 && res.data?.message?.includes('Session invalidated due to password change'),
        'Previously issued Bearer token rejected with 401 after password reset'
      );
    }

    // TEST 15: Login with old password fails
    {
      const res = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'driver.reset@example.com',
          password: originalPassword
        })
      });
      assert(
        res.status === 401 && res.data?.message?.includes('Invalid email or password'),
        'Login with old password fails with 401 Unauthorized'
      );
    }

    // TEST 16: Login with new password succeeds and issues active session
    let postResetCookie = null;
    let postResetToken = null;
    {
      const res = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'driver.reset@example.com',
          password: newPassword
        })
      });
      postResetCookie = res.cookies?.split(';')[0];
      postResetToken = res.data?.data?.token;

      assert(
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.user?.email === 'driver.reset@example.com',
        'Login with new password succeeds with 200 and returns authenticated profile'
      );
    }

    // TEST 17: Newly issued session works normally for protected requests
    {
      const meCookie = await request('/auth/me', {
        headers: { Cookie: postResetCookie }
      });
      const meBearer = await request('/auth/me', {
        headers: { Authorization: `Bearer ${postResetToken}` }
      });
      assert(
        meCookie.status === 200 &&
          meBearer.status === 200 &&
          meCookie.data?.data?.user?.email === 'driver.reset@example.com',
        'Newly issued session after password reset functions normally on protected endpoints'
      );
    }

    console.log('\n====================================================');
    console.log(`TEST SUMMARY: ${testPassed}/${testTotal} PASSED`);
    console.log('====================================================\n');

    if (testPassed !== testTotal) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Fatal error during test run:', err);
    process.exitCode = 1;
  } finally {
    if (server) server.close();
    if (mongoose.connection.readyState !== 0) await mongoose.connection.close();
    if (mongod) await mongod.stop();
  }
};

runTests();
