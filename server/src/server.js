import app from './app.js';
import { config } from './config/env.js';
import { connectDB, closeDB } from './config/db.js';
import { connectRedis, closeRedis } from './config/redis.js';
import { logger } from './utils/logger.js';

let server;

/**
 * Start the HTTP server and establish database & Redis connections
 */
const startServer = async () => {
  logger.info(`Starting EV-Share backend service in [${config.nodeEnv}] mode...`);

  // Production security pre-flight check
  if (config.isProduction) {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'ev_share_super_secure_jwt_secret_key_2026') {
      logger.error('CRITICAL SECURITY ERROR: JWT_SECRET must be configured with a unique, secure secret in production environment.');
      process.exit(1);
    }
  }

  // Initialize data persistence layers
  await connectDB();
  await connectRedis();

  // Start Express HTTP listener
  server = app.listen(config.port, () => {
    logger.info(`EV-Share API Server is listening on port ${config.port}`);
    logger.info(`Health check available at: http://localhost:${config.port}/api/health`);
  });
};

/**
 * Handle graceful shutdown
 */
const handleGracefulShutdown = async (signal) => {
  logger.info(`Received ${signal}. Initiating graceful shutdown...`);

  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed.');
      await closeDB();
      await closeRedis();
      logger.info('Graceful shutdown completed. Exiting process.');
      process.exit(0);
    });

    // Force shutdown after 10 seconds if not closed cleanly
    setTimeout(() => {
      logger.error('Forceful shutdown after timeout.');
      process.exit(1);
    }, 10000);
  } else {
    await closeDB();
    await closeRedis();
    process.exit(0);
  }
};

process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

// Launch server
startServer();
