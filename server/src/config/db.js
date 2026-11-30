import mongoose from 'mongoose';
import { config } from './env.js';
import { logger } from '../utils/logger.js';

let isConnectedBefore = false;

/**
 * Map mongoose readyState numeric code to human-readable status string
 */
export const getDBStatus = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };
  return states[mongoose.connection.readyState] || 'unknown';
};

/**
 * Establish connection to MongoDB using Mongoose
 */
export const connectDB = async () => {
  try {
    // Configure mongoose connection options
    const options = {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of hanging indefinitely
      socketTimeoutMS: 45000
    };

    // Attach connection event listeners
    mongoose.connection.on('connected', () => {
      isConnectedBefore = true;
      logger.info('MongoDB connection established successfully.');
    });

    mongoose.connection.on('error', (err) => {
      logger.error(`MongoDB connection error: ${err.message}`);
    });

    mongoose.connection.on('disconnected', () => {
      if (isConnectedBefore) {
        logger.warn('MongoDB connection lost. Attempting reconnection...');
      }
    });

    logger.info(`Attempting to connect to MongoDB...`);
    await mongoose.connect(config.mongodbUri, options);
    return true;
  } catch (error) {
    logger.error(`Failed to connect to MongoDB: ${error.message}`);
    logger.warn('The server will continue running, but database operations will fail until MongoDB is available.');
    return false;
  }
};

/**
 * Gracefully close MongoDB connection
 */
export const closeDB = async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
      logger.info('MongoDB connection closed cleanly.');
    }
  } catch (error) {
    logger.error(`Error closing MongoDB connection: ${error.message}`);
  }
};
