import { createClient } from 'redis';
import { config } from './env.js';
import { logger } from '../utils/logger.js';

let redisClient = null;
let redisStatus = 'disconnected';
let hasConnectedOnce = false;

/**
 * Get the current operational status of the Redis client
 */
export const getRedisStatus = () => {
  if (redisClient && redisClient.isReady) {
    return 'connected';
  }
  if (redisClient && redisClient.isOpen) {
    return 'connecting';
  }
  return redisStatus;
};

/**
 * Get the initialized Redis client instance for use in future modules
 * (caching, locking, rate-limiting, session management, queues)
 */
export const getRedisClient = () => {
  return redisClient;
};

/**
 * Establish a clean connection to Redis with graceful error handling
 */
export const connectRedis = async () => {
  try {
    redisStatus = 'connecting';
    logger.info('Attempting to connect to Redis...');

    redisClient = createClient({
      url: config.redisUrl,
      socket: {
        connectTimeout: 3000,
        reconnectStrategy: (retries) => {
          // If server never reached Redis on initial startup, avoid stalling
          if (!hasConnectedOnce && retries >= 1) {
            return false;
          }
          if (retries > 5) {
            logger.warn('Max Redis reconnect attempts reached. Redis will remain in disconnected state.');
            redisStatus = 'disconnected';
            return false;
          }
          return Math.min(retries * 500, 2000);
        }
      }
    });

    // Event listeners
    redisClient.on('connect', () => {
      redisStatus = 'connecting';
      logger.info('Redis socket connected.');
    });

    redisClient.on('ready', () => {
      hasConnectedOnce = true;
      redisStatus = 'connected';
      logger.info('Redis client ready for commands.');
    });

    redisClient.on('error', (err) => {
      redisStatus = 'disconnected';
      logger.error(`Redis client error: ${err.message}`);
    });

    redisClient.on('end', () => {
      redisStatus = 'disconnected';
      logger.warn('Redis client connection closed.');
    });

    await redisClient.connect();
    return true;
  } catch (error) {
    redisStatus = 'disconnected';
    logger.error(`Failed to connect to Redis: ${error.message}`);
    logger.warn('The server will continue running, but Redis caching/locks will be unavailable until Redis is started.');
    return false;
  }
};

/**
 * Gracefully disconnect Redis client
 */
export const closeRedis = async () => {
  try {
    if (redisClient && redisClient.isOpen) {
      await redisClient.quit();
      logger.info('Redis connection closed cleanly.');
    }
  } catch (error) {
    logger.error(`Error closing Redis connection: ${error.message}`);
  }
};
