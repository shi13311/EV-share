import crypto from 'crypto';
import { getRedisClient } from '../config/redis.js';
import { logger } from '../utils/logger.js';
import { AppError, ConflictError } from '../utils/appError.js';

// Fallback in-memory lock store for testing or when Redis is unavailable
const memoryLockStore = new Map();

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
`;

/**
 * Acquire a distributed lock.
 *
 * @param {string} lockKey - Key identifier (e.g. 'lock:booking:chargerId:slotTime')
 * @param {number} ttlSeconds - Time-to-live in seconds before auto-expiration
 * @returns {Promise<string|null>} - Returns the unique lock token if acquired, or null if busy
 */
export const acquireLock = async (lockKey, ttlSeconds = 10) => {
  const token = crypto.randomUUID();

  // Try Redis first
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      const result = await client.set(lockKey, token, {
        NX: true,
        EX: ttlSeconds
      });
      if (result === 'OK') {
        return token;
      }
      return null;
    }
  } catch (err) {
    logger.warn(`Redis acquireLock error for key [${lockKey}]: ${err.message}. Trying memory lock.`);
  }

  // Fallback in-memory lock
  const existing = memoryLockStore.get(lockKey);
  const now = Date.now();
  if (existing && existing.expiresAt > now) {
    return null; // Already locked
  }

  memoryLockStore.set(lockKey, {
    token,
    expiresAt: now + ttlSeconds * 1000
  });

  return token;
};

/**
 * Release a distributed lock safely using matching token.
 *
 * @param {string} lockKey - Lock key identifier
 * @param {string} token - Token returned by acquireLock
 * @returns {Promise<boolean>} - True if successfully released, false otherwise
 */
export const releaseLock = async (lockKey, token) => {
  if (!token) return false;

  let releasedRedis = false;
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      const result = await client.eval(RELEASE_LOCK_LUA, {
        keys: [lockKey],
        arguments: [token]
      });
      releasedRedis = result === 1;
    }
  } catch (err) {
    logger.warn(`Redis releaseLock error for key [${lockKey}]: ${err.message}`);
  }

  // Fallback in-memory check
  const mem = memoryLockStore.get(lockKey);
  if (mem && mem.token === token) {
    memoryLockStore.delete(lockKey);
    return true;
  }

  return releasedRedis;
};

/**
 * Check if a key is currently locked
 *
 * @param {string} lockKey
 * @returns {Promise<boolean>}
 */
export const isLocked = async (lockKey) => {
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      const val = await client.get(lockKey);
      if (val) return true;
    }
  } catch (err) {
    logger.warn(`Redis isLocked error for key [${lockKey}]: ${err.message}`);
  }

  const mem = memoryLockStore.get(lockKey);
  if (mem && mem.expiresAt > Date.now()) {
    return true;
  }
  return false;
};

let simulatedRedisFailure = false;

/**
 * Configure simulated Redis failure for testing resiliency
 */
export const setSimulatedRedisFailure = (val) => {
  simulatedRedisFailure = Boolean(val);
};

export const getSimulatedRedisFailure = () => simulatedRedisFailure;

/**
 * Build deterministic lock key for a charging slot reservation
 */
export const buildBookingLockKey = (chargerId, startAt, endAt) => {
  const startIso = startAt instanceof Date ? startAt.toISOString() : String(startAt);
  const endIso = endAt instanceof Date ? endAt.toISOString() : String(endAt);
  return `evshare:booking-lock:charger:${chargerId}:start:${startIso}:end:${endIso}`;
};

/**
 * Acquire distributed lock specifically for booking creation.
 * Fails safely with 503 if Redis encounters an unexpected error.
 * Returns unique token if acquired; throws 409 Conflict if locked.
 */
export const acquireBookingLock = async (lockKey, ttlSeconds = 45) => {
  if (simulatedRedisFailure) {
    throw new AppError('Booking service is temporarily unavailable. Please try again.', 503);
  }

  const token = crypto.randomUUID();

  // Try Redis first
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      const result = await client.set(lockKey, token, {
        NX: true,
        EX: ttlSeconds
      });
      if (result === 'OK') {
        return token;
      }
      throw new ConflictError('This charging slot is currently being reserved by another user. Please try again.');
    }
  } catch (err) {
    if (err instanceof ConflictError) {
      throw err;
    }
    logger.warn(`Redis acquireBookingLock error for key [${lockKey}]: ${err.message}`);
    throw new AppError('Booking service is temporarily unavailable. Please try again.', 503);
  }

  // Fallback in-memory lock for testing/standalone dev
  const existing = memoryLockStore.get(lockKey);
  const now = Date.now();
  if (existing && existing.expiresAt > now) {
    throw new ConflictError('This charging slot is currently being reserved by another user. Please try again.');
  }

  memoryLockStore.set(lockKey, {
    token,
    expiresAt: now + ttlSeconds * 1000
  });

  return token;
};

/**
 * Build deterministic lock key for payment processing
 */
export const buildPaymentLockKey = (paymentId) => {
  return `evshare:payment-lock:${paymentId}`;
};

/**
 * Acquire distributed lock specifically for payment processing.
 * Returns unique token if acquired; throws 409 Conflict if locked.
 */
export const acquirePaymentLock = async (paymentId, ttlSeconds = 30) => {
  const lockKey = buildPaymentLockKey(paymentId);
  const token = await acquireLock(lockKey, ttlSeconds);
  if (!token) {
    throw new ConflictError('A payment transaction is already being processed for this booking. Please wait.');
  }
  return token;
};

