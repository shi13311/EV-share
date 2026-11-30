import { getRedisClient } from '../config/redis.js';
import { logger } from '../utils/logger.js';

// In-memory fallback bucket store if Redis is disconnected or during local memory testing
const memoryStore = new Map();

// Periodic cleanup of stale memory entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of memoryStore.entries()) {
    if (record.resetTime <= now) {
      memoryStore.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

/**
 * Factory to create rate limiting middleware with distributed Redis storage and in-memory fallback
 *
 * @param {object} options
 * @param {number} options.windowMs - Time window in milliseconds
 * @param {number} options.max - Maximum allowed requests per window
 * @param {string} options.message - Error message when rate limit exceeded
 * @param {string} options.keyPrefix - Prefix for Redis / cache key
 */
export const createRateLimiter = ({
  windowMs = 60 * 1000,
  max = 100,
  message = 'Too many requests from this IP, please try again later.',
  keyPrefix = 'rl'
}) => {
  return async (req, res, next) => {
    // In test environment, bypass rate limiter so large integration suites run unimpeded
    if (process.env.NODE_ENV === 'test' && !req.headers['x-test-rate-limit']) {
      return next();
    }

    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const key = `evshare:ratelimit:${keyPrefix}:${ip}`;
    const windowSeconds = Math.ceil(windowMs / 1000);

    const redis = getRedisClient();
    let currentHits = 0;
    let ttlSeconds = windowSeconds;

    if (redis && redis.isReady) {
      try {
        currentHits = await redis.incr(key);
        if (currentHits === 1) {
          await redis.expire(key, windowSeconds);
        } else {
          const ttl = await redis.ttl(key);
          if (ttl > 0) ttlSeconds = ttl;
        }
      } catch (redisErr) {
        logger.warn(`Redis rate limit check failed, falling back to memory: ${redisErr.message}`);
        currentHits = null; // trigger memory fallback below
      }
    } else {
      currentHits = null; // Redis not ready, use memory fallback
    }

    // In-memory fallback
    if (currentHits === null) {
      const now = Date.now();
      const record = memoryStore.get(key);

      if (!record || record.resetTime <= now) {
        memoryStore.set(key, { count: 1, resetTime: now + windowMs });
        currentHits = 1;
        ttlSeconds = windowSeconds;
      } else {
        record.count += 1;
        currentHits = record.count;
        ttlSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000));
      }
    }

    // Standard rate limit headers
    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - currentHits));
    res.setHeader('RateLimit-Reset', ttlSeconds);

    if (currentHits > max) {
      res.setHeader('Retry-After', ttlSeconds);
      return res.status(429).json({
        success: false,
        message
      });
    }

    next();
  };
};

// 1. Strict Limiter for Public Authentication (Login & Register) - 30 attempts per 15 minutes
export const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please try again after 15 minutes.',
  keyPrefix: 'auth'
});

// 1b. Strict Limiter for Password Reset Requests - 5 requests per 15 minutes
export const passwordResetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many password reset requests from this IP. Please try again after 15 minutes.',
  keyPrefix: 'pwdreset'
});

// 2. Sensitive Payment Limiter - 20 transactions per minute
export const paymentLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'Payment request limit reached. Please wait a moment before trying again.',
  keyPrefix: 'pay'
});

// 3. Review & Report Submission Limiter - 20 submissions per 5 minutes
export const reviewLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  message: 'You are submitting reviews/reports too rapidly. Please slow down.',
  keyPrefix: 'rev'
});

// 4. Admin Management Limiter - 60 operations per minute
export const adminLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Admin rate limit exceeded. Please wait a moment.',
  keyPrefix: 'adm'
});

// 5. Global API Limiter - 200 requests per minute
export const globalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 200,
  message: 'High traffic detected. Please slow down requests.',
  keyPrefix: 'api'
});

export default {
  createRateLimiter,
  authLimiter,
  passwordResetLimiter,
  paymentLimiter,
  reviewLimiter,
  adminLimiter,
  globalApiLimiter
};
