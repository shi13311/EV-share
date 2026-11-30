import { getDBStatus } from '../config/db.js';
import { getRedisStatus } from '../config/redis.js';
import { config } from '../config/env.js';

/**
 * Health check controller
 * Exposes service health statuses for the API, MongoDB, and Redis
 */
export const getHealth = async (req, res) => {
  const dbStatus = getDBStatus();
  const redisStatus = getRedisStatus();

  return res.status(200).json({
    success: true,
    message: 'EV-Share API is running',
    services: {
      api: 'up',
      database: dbStatus,
      redis: redisStatus
    },
    environment: config.nodeEnv,
    timestamp: new Date().toISOString()
  });
};
