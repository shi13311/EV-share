import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { User } from '../models/user.model.js';
import { logger } from '../utils/logger.js';

/**
 * Seed initial platform administrator safely from environment variables
 */
export const seedAdminUser = async () => {
  try {
    const adminEmail = config.admin.email;

    // Check if an admin account already exists
    const existingAdmin = await User.findOne({
      $or: [{ role: 'admin' }, { email: adminEmail }]
    });

    if (existingAdmin) {
      logger.info(`Admin account already present in database (${existingAdmin.email}). Skipping creation.`);
      return existingAdmin;
    }

    logger.info(`Creating initial platform admin account for: ${adminEmail}...`);

    const admin = await User.create({
      name: config.admin.name,
      email: adminEmail,
      mobile: config.admin.mobile,
      password: config.admin.password, // Pre-save hook will hash this securely
      role: 'admin',
      status: 'active'
    });

    logger.info(`Admin account created successfully: ${admin.email} (Role: admin)`);
    return admin;
  } catch (error) {
    logger.error(`Error during admin seeding: ${error.message}`);
    throw error;
  }
};

// If executed directly from command line (e.g. node src/scripts/seedAdmin.js)
const isDirectExecution = process.argv[1]?.replace(/\\/g, '/').endsWith('src/scripts/seedAdmin.js');

if (isDirectExecution) {
  (async () => {
    try {
      logger.info('Connecting to MongoDB for admin seeding...');
      await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 });
      await seedAdminUser();
      await mongoose.connection.close();
      logger.info('Database connection closed cleanly.');
      process.exit(0);
    } catch (err) {
      logger.error('Failed to run seed script:', err.message);
      process.exit(1);
    }
  })();
}
