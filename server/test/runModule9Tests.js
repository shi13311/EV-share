import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import http from 'http';
import app from '../src/app.js';
import {
  User,
  Vehicle,
  Charger,
  ChargerSchedule,
  Booking,
  Payment,
  Review,
  ReviewReport
} from '../src/models/index.js';
import { recalculateChargerRating } from '../src/services/reviewRating.service.js';
import { seedAdminUser } from '../src/scripts/seedAdmin.js';
import { config } from '../src/config/env.js';

let mongoServer;
let server;
let baseUrl;

const runTests = async () => {
  console.log('--- STARTING MODULE 9 TEST SUITE: REVIEWS, RATINGS & REPORTS ---');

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

  const test = async (name, fn) => {
    total++;
    try {
      await fn();
      console.log(`  ✓ [TEST ${total}] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ [TEST ${total}] ${name}`);
      console.error(`    Error: ${err.message}`);
    }
  };

  const request = async (path, options = {}) => {
    const url = `${baseUrl}${path}`;
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const res = await fetch(url, { ...options, headers });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data };
  };

  try {
    // ----------------------------------------------------
    // SEED USERS, CHARGERS, VEHICLES, BOOKINGS
    // ----------------------------------------------------
    // 1. Host 1
    const host1Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Helen',
        email: 'helen@host.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876544001',
        role: 'host',
        chargerLocation: '100 Green Avenue, Bandra, Mumbai',
        availableConnectors: ['TYPE_2', 'CCS2']
      })
    });
    const host1Token = host1Res.data.data.token;
    const host1Id = host1Res.data.data.user._id;

    // 2. Host 2 (Another Host)
    const host2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Host Hugo',
        email: 'hugo@host.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876544002',
        role: 'host',
        chargerLocation: '200 Blue Boulevard, Andheri, Mumbai',
        availableConnectors: ['CCS2']
      })
    });
    const host2Token = host2Res.data.data.token;
    const host2Id = host2Res.data.data.user._id;

    // 3. Driver 1
    const driver1Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Dan',
        email: 'dan@driver.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876544003',
        role: 'driver',
        vehicleName: 'Hyundai Ioniq 5',
        connectorType: 'CCS2'
      })
    });
    const driver1Token = driver1Res.data.data.token;
    const driver1Id = driver1Res.data.data.user._id;

    // 4. Driver 2
    const driver2Res = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Driver Donna',
        email: 'donna@driver.com',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        mobile: '+919876544004',
        role: 'driver',
        vehicleName: 'Tata Nexon EV',
        connectorType: 'CCS2'
      })
    });
    const driver2Token = driver2Res.data.data.token;
    const driver2Id = driver2Res.data.data.user._id;

    // 5. Admin
    await seedAdminUser();
    const adminRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: config.admin.email,
        password: config.admin.password
      })
    });
    const adminToken = adminRes.data.data.token;
    const adminId = adminRes.data.data.user._id;

    // 6. Driver 1 Vehicle
    const v1Res = await request('/vehicles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${driver1Token}` },
      body: JSON.stringify({
        make: 'Hyundai',
        model: 'Ioniq 5',
        year: 2024,
        registrationNumber: 'MH02EV1001',
        connectorType: 'CCS2',
        chargingSpeed: 'DC_FAST',
        batteryCapacity: 72.6
      })
    });
    const vehicle1Id = v1Res.data.data.vehicle._id;

    // 7. Driver 2 Vehicle
    const v2Res = await request('/vehicles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${driver2Token}` },
      body: JSON.stringify({
        make: 'Tata',
        model: 'Nexon EV',
        year: 2023,
        registrationNumber: 'MH02EV2002',
        connectorType: 'CCS2',
        chargingSpeed: 'NORMAL',
        batteryCapacity: 40.5
      })
    });
    const vehicle2Id = v2Res.data.data.vehicle._id;

    // 8. Charger Listing for Host 1
    const chargerRes = await request('/host/chargers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${host1Token}` },
      body: JSON.stringify({
        title: 'Bandra Supercharger Oasis',
        description: 'Prime fast charging location',
        address: '50 Hill Road, Bandra West',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400050',
        latitude: 19.055,
        longitude: 72.83,
        chargerType: 'DC_FAST',
        connectorType: 'CCS2',
        powerOutput: 60,
        pricing: {
          type: 'PER_HOUR',
          amount: 300,
          currency: 'INR'
        }
      })
    });
    const charger1Id = chargerRes.data.data.charger._id;

    // Approve charger & set schedule
    await Charger.findByIdAndUpdate(charger1Id, {
      verificationStatus: 'APPROVED',
      status: 'ACTIVE'
    });

    await ChargerSchedule.create({
      charger: charger1Id,
      timezone: 'Asia/Kolkata',
      weeklySchedule: {
        monday: { enabled: true, windows: [{ startTime: '06:00', endTime: '23:00' }] },
        tuesday: { enabled: true, windows: [{ startTime: '06:00', endTime: '23:00' }] },
        wednesday: { enabled: true, windows: [{ startTime: '06:00', endTime: '23:00' }] },
        thursday: { enabled: true, windows: [{ startTime: '06:00', endTime: '23:00' }] },
        friday: { enabled: true, windows: [{ startTime: '06:00', endTime: '23:00' }] },
        saturday: { enabled: true, windows: [{ startTime: '06:00', endTime: '23:00' }] },
        sunday: { enabled: true, windows: [{ startTime: '06:00', endTime: '23:00' }] }
      }
    });

    // Helper: Seed past completed booking
    const seedCompletedBooking = async (driverId, vehicleId, startTimeStr, endTimeStr) => {
      const pastStart = new Date(Date.now() - 4 * 60 * 60 * 1000); // 4 hours ago
      const pastEnd = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
      const code = `EVS-CMP-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

      const booking = new Booking({
        bookingCode: code,
        driver: driverId,
        host: host1Id,
        charger: charger1Id,
        vehicle: vehicleId,
        date: pastStart.toISOString().split('T')[0],
        startTime: startTimeStr || '10:00',
        endTime: endTimeStr || '12:00',
        startAt: pastStart,
        endAt: pastEnd,
        durationMinutes: 120,
        status: 'COMPLETED',
        paymentStatus: 'PAID',
        pricingSnapshot: {
          pricingType: 'PER_HOUR',
          amount: 300,
          currency: 'INR',
          subtotal: 600,
          totalAmount: 600
        },
        chargerSnapshot: {
          title: 'Bandra Supercharger Oasis',
          address: '50 Hill Road',
          city: 'Mumbai',
          connectorType: 'CCS2',
          chargerType: 'DC_FAST',
          powerOutput: 60
        },
        vehicleSnapshot: {
          make: 'Hyundai',
          model: 'Ioniq 5',
          registrationNumber: 'MH02EV1001',
          connectorType: 'CCS2'
        }
      });
      return await booking.save();
    };

    const bookingCompleted1 = await seedCompletedBooking(driver1Id, vehicle1Id, '08:00', '10:00');
    const bookingCompleted2 = await seedCompletedBooking(driver2Id, vehicle2Id, '11:00', '13:00');

    // ====================================================
    // TESTS
    // ====================================================

    // TEST 1: Driver can review completed own booking
    let review1 = null;
    await test('POST /api/reviews allows driver to review their completed booking', async () => {
      const res = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          bookingId: bookingCompleted1._id,
          rating: 5,
          title: 'Outstanding Charging Speed',
          comment: 'The 60kW DC charger reached 80% battery in just 25 minutes! Clean area.'
        })
      });

      if (res.status !== 201) {
        throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.data)}`);
      }

      const rev = res.data.data.review;
      if (rev.rating !== 5 || rev.status !== 'PUBLISHED') {
        throw new Error(`Invalid review data returned: ${JSON.stringify(rev)}`);
      }
      review1 = rev;

      // Verify charger rating updated
      const chargerDoc = await Charger.findById(charger1Id);
      if (chargerDoc.ratingCount !== 1 || chargerDoc.ratingAverage !== 5) {
        throw new Error(`Charger rating not updated. Count: ${chargerDoc.ratingCount}, Avg: ${chargerDoc.ratingAverage}`);
      }
      if (chargerDoc.ratingDistribution[5] !== 1) {
        throw new Error('Rating distribution 5-star count should be 1');
      }
    });

    // TEST 2: Driver cannot review another Driver's booking
    await test("POST /api/reviews returns 403 Forbidden for another driver's booking", async () => {
      const res = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` }, // Driver 1 tries to review Driver 2's booking
        body: JSON.stringify({
          bookingId: bookingCompleted2._id,
          rating: 4,
          comment: 'Trying to review another user booking'
        })
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403, got ${res.status}`);
      }
    });

    // TEST 3: Driver cannot review pending / confirmed booking in the future
    await test('POST /api/reviews returns 400 Bad Request for future/uncompleted booking', async () => {
      // Create a future booking
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const futureEnd = new Date(Date.now() + 26 * 60 * 60 * 1000);

      const futureBooking = new Booking({
        bookingCode: 'EVS-FUT-11111',
        driver: driver1Id,
        host: host1Id,
        charger: charger1Id,
        vehicle: vehicle1Id,
        date: futureStart.toISOString().split('T')[0],
        startTime: '14:00',
        endTime: '16:00',
        startAt: futureStart,
        endAt: futureEnd,
        durationMinutes: 120,
        status: 'CONFIRMED',
        pricingSnapshot: { pricingType: 'PER_HOUR', amount: 300, currency: 'INR', subtotal: 600, totalAmount: 600 },
        chargerSnapshot: { title: 'T', address: 'A', city: 'C', connectorType: 'CCS2', chargerType: 'DC_FAST', powerOutput: 60 },
        vehicleSnapshot: { make: 'M', model: 'M', registrationNumber: 'R', connectorType: 'CCS2' }
      });
      await futureBooking.save();

      const res = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          bookingId: futureBooking._id,
          rating: 4,
          comment: 'Reviewing before session completes'
        })
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400 Bad Request, got ${res.status}`);
      }
    });

    // TEST 4: Driver cannot review cancelled booking
    await test('POST /api/reviews returns 400 Bad Request for cancelled booking', async () => {
      const pastStart = new Date(Date.now() - 5 * 60 * 60 * 1000);
      const pastEnd = new Date(Date.now() - 4 * 60 * 60 * 1000);

      const cancelledBooking = new Booking({
        bookingCode: 'EVS-CAN-22222',
        driver: driver1Id,
        host: host1Id,
        charger: charger1Id,
        vehicle: vehicle1Id,
        date: pastStart.toISOString().split('T')[0],
        startTime: '08:00',
        endTime: '09:00',
        startAt: pastStart,
        endAt: pastEnd,
        durationMinutes: 60,
        status: 'CANCELLED',
        pricingSnapshot: { pricingType: 'PER_HOUR', amount: 300, currency: 'INR', subtotal: 300, totalAmount: 300 },
        chargerSnapshot: { title: 'T', address: 'A', city: 'C', connectorType: 'CCS2', chargerType: 'DC_FAST', powerOutput: 60 },
        vehicleSnapshot: { make: 'M', model: 'M', registrationNumber: 'R', connectorType: 'CCS2' }
      });
      await cancelledBooking.save();

      const res = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          bookingId: cancelledBooking._id,
          rating: 3,
          comment: 'Reviewing cancelled booking'
        })
      });

      if (res.status !== 400) {
        throw new Error(`Expected 400, got ${res.status}`);
      }
    });

    // TEST 5: One review per booking enforced (409 Conflict)
    await test('POST /api/reviews rejects second review for same booking with 409 Conflict', async () => {
      const res = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          bookingId: bookingCompleted1._id,
          rating: 4,
          comment: 'Second attempt to review same booking'
        })
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict, got ${res.status}`);
      }
    });

    // TEST 6: Concurrency / Database Uniqueness Protection
    await test('Unique database index rejects duplicate reviews under concurrency race conditions', async () => {
      const duplicateReview = new Review({
        booking: bookingCompleted1._id,
        charger: charger1Id,
        driver: driver1Id,
        host: host1Id,
        rating: 5,
        comment: 'Concurrent direct database insertion attempt'
      });

      let threwDuplicateError = false;
      try {
        await duplicateReview.save();
      } catch (err) {
        threwDuplicateError = err.code === 11000;
      }

      if (!threwDuplicateError) {
        throw new Error('Database unique index on booking did not block duplicate review');
      }
    });

    // TEST 7: Invalid ratings rejected (0, 6, 4.5, strings)
    await test('POST /api/reviews rejects invalid rating values with 400 Bad Request', async () => {
      const bookingX = await seedCompletedBooking(driver1Id, vehicle1Id, '14:00', '15:00');

      // Test rating: 0
      const res0 = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: bookingX._id, rating: 0, comment: 'Invalid 0 rating' })
      });
      if (res0.status !== 400) throw new Error('Rating 0 was not rejected');

      // Test rating: 6
      const res6 = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: bookingX._id, rating: 6, comment: 'Invalid 6 rating' })
      });
      if (res6.status !== 400) throw new Error('Rating 6 was not rejected');

      // Test decimal rating: 4.5
      const resDec = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: bookingX._id, rating: 4.5, comment: 'Invalid 4.5 decimal rating' })
      });
      if (resDec.status !== 400) throw new Error('Decimal rating 4.5 was not rejected');
    });

    // TEST 8: Comment validation (empty comment or > 1000 chars rejected)
    await test('POST /api/reviews enforces comment min/max character limits', async () => {
      const bookingY = await seedCompletedBooking(driver1Id, vehicle1Id, '15:00', '16:00');

      // Empty comment
      const resEmpty = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: bookingY._id, rating: 4, comment: '   ' })
      });
      if (resEmpty.status !== 400) throw new Error('Empty comment was not rejected');

      // Excessive comment (> 1000 chars)
      const resLong = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({ bookingId: bookingY._id, rating: 4, comment: 'a'.repeat(1005) })
      });
      if (resLong.status !== 400) throw new Error('Comment exceeding 1000 characters was not rejected');
    });

    // TEST 9: Content sanitization strips HTML tags
    await test('Review content sanitization strips HTML markup to prevent XSS', async () => {
      const bookingZ = await seedCompletedBooking(driver1Id, vehicle1Id, '16:00', '17:00');

      const res = await request('/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          bookingId: bookingZ._id,
          rating: 4,
          title: '<b>Bold Title</b>',
          comment: '<script>alert("XSS")</script>Friendly host, fast charging session.'
        })
      });

      if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
      const rev = res.data.data.review;
      if (rev.title.includes('<b>') || rev.comment.includes('<script>')) {
        throw new Error('HTML tags were not stripped during sanitization');
      }
      if (!rev.comment.includes('Friendly host')) {
        throw new Error('Valid content was corrupted');
      }
    });

    // TEST 10: Driver can edit own review and rating aggregate recalculates
    await test('PATCH /api/reviews/:id updates review and recalculates charger rating', async () => {
      // Change review1 from 5 stars to 3 stars
      const res = await request(`/reviews/${review1._id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driver1Token}` },
        body: JSON.stringify({
          rating: 3,
          comment: 'Updated: host was slightly late to open gate, but charger worked.'
        })
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
      if (res.data.data.review.rating !== 3) {
        throw new Error(`Expected rating 3, got ${res.data.data.review.rating}`);
      }

      // Check charger rating summary
      const chargerDoc = await Charger.findById(charger1Id);
      if (chargerDoc.ratingAverage !== 3.5) {
        // We have two reviews now: review1 (now 3) and review from TEST 9 (rating 4) -> (3+4)/2 = 3.5
        throw new Error(`Expected ratingAverage 3.5, got ${chargerDoc.ratingAverage}`);
      }
      if (chargerDoc.ratingDistribution[3] !== 1 || chargerDoc.ratingDistribution[5] !== 0) {
        throw new Error('Rating distribution was not updated correctly after rating change');
      }
    });

    // TEST 11: Driver cannot edit another user's review
    await test("PATCH /api/reviews/:id returns 403 Forbidden for another user's review", async () => {
      const res = await request(`/reviews/${review1._id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driver2Token}` },
        body: JSON.stringify({ rating: 1, comment: 'Hacking review' })
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403, got ${res.status}`);
      }
    });

    // TEST 12: Host can view reviews for their chargers
    await test('GET /api/host/reviews returns reviews for host chargers', async () => {
      const res = await request('/host/reviews', {
        headers: { Authorization: `Bearer ${host1Token}` }
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
      const { reviews, pagination } = res.data.data;
      if (!Array.isArray(reviews) || reviews.length < 1) {
        throw new Error('Expected host reviews array');
      }
      if (!pagination || pagination.total < 1) {
        throw new Error('Expected pagination metadata');
      }
    });

    // TEST 13: Host cannot edit Driver review content
    await test('Host cannot edit Driver review text or rating', async () => {
      const res = await request(`/reviews/${review1._id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({ rating: 5, comment: 'Host trying to elevate score' })
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      }
    });

    // TEST 14: Host can reply to own charger review
    await test('POST /api/reviews/:id/reply allows host to reply to review', async () => {
      const res = await request(`/reviews/${review1._id}/reply`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          reply: 'Thank you for your feedback! The gate mechanism has now been fully automated.'
        })
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.data)}`);
      }
      const rev = res.data.data.review;
      if (!rev.hostReply?.reply || !rev.hostReply.repliedAt) {
        throw new Error('Host reply not saved on review document');
      }
    });

    // TEST 15: Another Host cannot reply to review for charger they do not own
    await test("POST /api/reviews/:id/reply returns 403 Forbidden for another host's charger review", async () => {
      const res = await request(`/reviews/${review1._id}/reply`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${host2Token}` }, // Host 2 does not own charger1
        body: JSON.stringify({ reply: 'Unauthorized reply attempt' })
      });

      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      }
    });

    // TEST 16: Host can edit their own reply
    await test('PATCH /api/reviews/:id/reply allows host to edit existing reply', async () => {
      const res = await request(`/reviews/${review1._id}/reply`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${host1Token}` },
        body: JSON.stringify({
          reply: 'Updated response: automated gate is now active 24/7.'
        })
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
      if (!res.data.data.review.hostReply.reply.includes('24/7')) {
        throw new Error('Host reply content was not updated');
      }
    });

    // TEST 17: Public API returns only PUBLISHED reviews and hides sensitive user data
    await test('GET /api/chargers/:id/reviews returns public reviews with privacy protection', async () => {
      const res = await request(`/chargers/${charger1Id}/reviews?page=1&limit=10&sort=newest`, {
        headers: { Authorization: `Bearer ${driver1Token}` }
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }

      const { reviews, ratingSummary, pagination } = res.data.data;
      if (!Array.isArray(reviews) || reviews.length < 1) {
        throw new Error('Expected reviews array');
      }
      if (!ratingSummary || ratingSummary.ratingAverage === undefined) {
        throw new Error('Missing ratingSummary in public endpoint');
      }

      // Check privacy: driver should only have name, not email or mobile
      const firstReview = reviews[0];
      if (firstReview.driver?.email || firstReview.driver?.mobile || firstReview.driver?.password) {
        throw new Error('Privacy breach: Sensitive driver fields leaked in public reviews!');
      }
      if (!firstReview.driver?.name) {
        throw new Error('Public review missing display name');
      }
    });

    // TEST 18: Driver can view their own reviews
    await test('GET /api/reviews/my returns driver submitted reviews', async () => {
      const res = await request('/reviews/my?page=1&limit=5', {
        headers: { Authorization: `Bearer ${driver1Token}` }
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
      const { reviews } = res.data.data;
      if (!Array.isArray(reviews) || reviews.length < 1) {
        throw new Error('Expected driver reviews');
      }
    });

    // TEST 19: Driver can report an inappropriate review
    await test('POST /api/reviews/:id/report submits report for moderation', async () => {
      const res = await request(`/reviews/${review1._id}/report`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver2Token}` },
        body: JSON.stringify({
          reason: 'INAPPROPRIATE_CONTENT',
          description: 'Contains misleading information regarding gate access.'
        })
      });

      if (res.status !== 201) {
        throw new Error(`Expected 201, got ${res.status}`);
      }

      // Verify report count incremented on review
      const revDoc = await Review.findById(review1._id);
      if (!revDoc.reported || revDoc.reportCount !== 1) {
        throw new Error('Review reported flag or count was not updated');
      }
    });

    // TEST 20: Duplicate report by same user is rejected (409 Conflict)
    await test('POST /api/reviews/:id/report rejects duplicate report from same user with 409', async () => {
      const res = await request(`/reviews/${review1._id}/report`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${driver2Token}` },
        body: JSON.stringify({
          reason: 'SPAM',
          description: 'Reporting again'
        })
      });

      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict for duplicate report, got ${res.status}`);
      }
    });

    // TEST 21: Driver deletes own review (soft delete) & rating updates
    await test('DELETE /api/reviews/:id deletes review and excludes it from public rating', async () => {
      const res = await request(`/reviews/${review1._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${driver1Token}` }
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }

      // Verify review marked REMOVED
      const revDoc = await Review.findById(review1._id);
      if (revDoc.status !== 'REMOVED') {
        throw new Error(`Expected status REMOVED, got ${revDoc.status}`);
      }

      // Verify charger rating recalculated without review1
      const chargerDoc = await Charger.findById(charger1Id);
      // Only the TEST 9 review (rating 4) remains published
      if (chargerDoc.ratingCount !== 1 || chargerDoc.ratingAverage !== 4) {
        throw new Error(`Rating not updated after deletion. Count: ${chargerDoc.ratingCount}, Avg: ${chargerDoc.ratingAverage}`);
      }
    });

    // TEST 22: Rating Rebuild Service reconciles ratings accurately
    await test('recalculateChargerRating service accurately reconciles charger rating summary', async () => {
      const summary = await recalculateChargerRating(charger1Id);
      if (summary.ratingCount !== 1 || summary.ratingAverage !== 4) {
        throw new Error(`Rebuild calculation mismatch: ${JSON.stringify(summary)}`);
      }
    });

  } finally {
    console.log(`\n========================================`);
    console.log(`MODULE 9 TESTS: ${passed}/${total} PASSED`);
    console.log(`========================================\n`);

    if (server) await new Promise((res) => server.close(res));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  }
};

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Test suite failed unexpectedly:', err);
    process.exit(1);
  });
