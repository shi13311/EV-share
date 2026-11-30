import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverEnvPath = path.resolve(__dirname, '../../.env');

// Explicitly load server/.env relative to this config module
dotenv.config({ path: serverEnvPath });
// Also run default dotenv.config() for environment fallbacks
dotenv.config();

export const config = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ev_share',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'ev_share_super_secure_jwt_secret_key_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: 'ev_token',
  cookieMaxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
  isDevelopment: (process.env.NODE_ENV || 'development') === 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest: (process.env.NODE_ENV || '').toLowerCase() === 'test',

  // Booking configuration (Module 7)
  bookingCancellationMinutes: parseInt(process.env.BOOKING_CANCELLATION_MINUTES, 10) || 30,

  // Payment configuration (Module 8)
  paymentTimeoutMinutes: parseInt(process.env.PAYMENT_TIMEOUT_MINUTES, 10) || 10,
  platformFeePercent: parseFloat(process.env.PLATFORM_FEE_PERCENT) || 0,
  taxPercent: parseFloat(process.env.TAX_PERCENT) || 0,
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || ''
  },

  // Admin seed credentials (controlled via environment variables)
  admin: {
    name: process.env.ADMIN_NAME || 'Platform Administrator',
    email: (process.env.ADMIN_EMAIL || 'admin@evshare.com').toLowerCase().trim(),
    password: process.env.ADMIN_PASSWORD || 'Admin@Secure2026!',
    mobile: process.env.ADMIN_MOBILE || '+12025550199'
  },

  // Email / SMTP configuration (Forgot Password & System Alerts)
  email: {
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: parseInt(process.env.SMTP_PORT, 10) || 587,
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpSecure: process.env.SMTP_SECURE === 'true',
    from: process.env.EMAIL_FROM || 'EV-Share <no-reply@evshare.com>'
  }
};
