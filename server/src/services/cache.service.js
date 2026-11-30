import crypto from 'crypto';
import { getRedisClient, getRedisStatus } from '../config/redis.js';
import { logger } from '../utils/logger.js';

const DEFAULT_CACHE_TTL = 60; // 60 seconds (within 30-120s specified range)

// In-memory fallback cache store when Redis server is offline or during testing
const memoryCacheStore = new Map();

/**
 * Generate a deterministic cache key from normalized query parameters
 *
 * @param {string} prefix - Key prefix (e.g., 'chargers:discovery')
 * @param {object} params - Request query parameters
 * @returns {string} - Deterministic cache key
 */
export const generateCacheKey = (prefix, params = {}) => {
  const normalized = {};
  Object.keys(params)
    .sort() // Alphabetically sort keys for deterministic hash
    .forEach((key) => {
      const val = params[key];
      if (val !== undefined && val !== null && val !== '') {
        if (key === 'latitude' || key === 'longitude') {
          const num = Number(val);
          normalized[key] = !isNaN(num) ? Number(num.toFixed(4)) : String(val).trim().toLowerCase();
        } else if (
          key === 'radius' ||
          key === 'page' ||
          key === 'limit' ||
          key === 'minPrice' ||
          key === 'maxPrice' ||
          key === 'minPower' ||
          key === 'maxPower'
        ) {
          const num = Number(val);
          normalized[key] = !isNaN(num) ? num : val;
        } else if (typeof val === 'number') {
          normalized[key] = val;
        } else if (Array.isArray(val)) {
          normalized[key] = [...val].sort();
        } else {
          normalized[key] = String(val).trim().toLowerCase();
        }
      }
    });

  const serialized = JSON.stringify(normalized);
  const hash = crypto.createHash('md5').update(serialized).digest('hex');
  return `${prefix}:${hash}`;
};

/**
 * Retrieve cached JSON data from Redis or fallback in-memory cache
 *
 * @param {string} key - Cache key
 * @returns {Promise<any|null>} - Parsed JSON object or null
 */
export const getCache = async (key) => {
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      const data = await client.get(key);
      if (data) return JSON.parse(data);
      return null;
    }
  } catch (err) {
    logger.warn(`Redis getCache failed for key [${key}]: ${err.message}. Checking fallback cache.`);
  }

  // Fallback in-memory cache check
  const memEntry = memoryCacheStore.get(key);
  if (memEntry) {
    if (Date.now() < memEntry.expiresAt) {
      return memEntry.value;
    }
    memoryCacheStore.delete(key);
  }

  return null;
};

/**
 * Store JSON data in Redis or fallback in-memory cache
 *
 * @param {string} key - Cache key
 * @param {any} value - Value to cache
 * @param {number} ttlSeconds - Time to live in seconds
 */
export const setCache = async (key, value, ttlSeconds = DEFAULT_CACHE_TTL) => {
  let savedInRedis = false;
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      const serialized = JSON.stringify(value);
      await client.set(key, serialized, { EX: ttlSeconds });
      savedInRedis = true;
    }
  } catch (err) {
    logger.warn(`Redis setCache failed for key [${key}]: ${err.message}. Using memory fallback.`);
  }

  // Always keep in fallback memory cache as secondary tier
  memoryCacheStore.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000
  });
};

/**
 * Invalidate all charger discovery cache entries (called on Host updates)
 */
export const invalidateChargerDiscoveryCache = async () => {
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      let cursor = 0;
      do {
        const reply = await client.scan(cursor, { MATCH: 'chargers:discovery:*', COUNT: 100 });
        cursor = reply.cursor;
        const keys = reply.keys;
        if (keys && keys.length > 0) {
          await client.del(keys);
        }
      } while (cursor !== 0);
    }
  } catch (err) {
    logger.warn(`Redis cache invalidation error: ${err.message}`);
  }

  // Invalidate in-memory fallback entries matching discovery prefix
  for (const k of memoryCacheStore.keys()) {
    if (k.startsWith('chargers:discovery:')) {
      memoryCacheStore.delete(k);
    }
  }
};

/**
 * Invalidate all availability cache entries for a specific charger
 *
 * @param {string} chargerId - Charger ID
 */
export const invalidateChargerAvailabilityCache = async (chargerId) => {
  const matchPattern = `evshare:availability:${chargerId}:*`;
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      let cursor = 0;
      do {
        const reply = await client.scan(cursor, { MATCH: matchPattern, COUNT: 100 });
        cursor = reply.cursor;
        const keys = reply.keys;
        if (keys && keys.length > 0) {
          await client.del(keys);
        }
      } while (cursor !== 0);
    }
  } catch (err) {
    logger.warn(`Redis availability cache invalidation error: ${err.message}`);
  }

  // Invalidate in-memory fallback entries matching pattern
  const prefix = `evshare:availability:${chargerId}:`;
  for (const k of memoryCacheStore.keys()) {
    if (k.startsWith(prefix)) {
      memoryCacheStore.delete(k);
    }
  }
};

/**
 * Invalidate all review and rating cache entries for a specific charger
 *
 * @param {string} chargerId - Charger ID
 */
export const invalidateChargerReviewCache = async (chargerId) => {
  const reviewsPattern = `evshare:charger-reviews:${chargerId}:*`;
  const ratingKey = `evshare:charger-rating:${chargerId}`;

  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      await client.del(ratingKey);

      let cursor = 0;
      do {
        const reply = await client.scan(cursor, { MATCH: reviewsPattern, COUNT: 100 });
        cursor = reply.cursor;
        const keys = reply.keys;
        if (keys && keys.length > 0) {
          await client.del(keys);
        }
      } while (cursor !== 0);
    }
  } catch (err) {
    logger.warn(`Redis review cache invalidation error: ${err.message}`);
  }

  // Invalidate in-memory fallback entries
  memoryCacheStore.delete(ratingKey);
  const reviewsPrefix = `evshare:charger-reviews:${chargerId}:`;
  for (const k of memoryCacheStore.keys()) {
    if (k.startsWith(reviewsPrefix)) {
      memoryCacheStore.delete(k);
    }
  }

  // Invalidate discovery cache as well so updated ratings propagate
  await invalidateChargerDiscoveryCache();
};

/**
 * Retrieve cached unread notification count
 *
 * @param {string} userId - User ID
 * @returns {Promise<number|null>}
 */
export const getUnreadNotificationCountCache = async (userId) => {
  const key = `evshare:notifications:unread:${userId}`;
  const cached = await getCache(key);
  if (cached !== null && cached !== undefined && typeof cached.count === 'number') {
    return cached.count;
  }
  return null;
};

/**
 * Cache unread notification count
 *
 * @param {string} userId - User ID
 * @param {number} count - Unread count
 * @param {number} [ttlSeconds=60] - TTL in seconds
 */
export const setUnreadNotificationCountCache = async (userId, count, ttlSeconds = 60) => {
  const key = `evshare:notifications:unread:${userId}`;
  await setCache(key, { count }, ttlSeconds);
};

/**
 * Invalidate unread notification count cache for a user
 *
 * @param {string} userId - User ID
 */
export const invalidateUnreadNotificationCountCache = async (userId) => {
  const key = `evshare:notifications:unread:${userId}`;
  try {
    const client = getRedisClient();
    if (client && client.isReady) {
      await client.del(key);
    }
  } catch (err) {
    logger.warn(`Redis notification unread count cache invalidation error: ${err.message}`);
  }

  // Fallback in-memory cache clear
  memoryCacheStore.delete(key);
};

