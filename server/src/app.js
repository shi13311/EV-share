import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { config } from './config/env.js';
import routes from './routes/index.js';
import { notFoundHandler } from './middleware/notFound.middleware.js';
import { errorHandler } from './middleware/error.middleware.js';
import { sanitizeNoSql } from './middleware/sanitizeNoSql.middleware.js';
import { csrfOriginProtection } from './middleware/csrf.middleware.js';
import { globalApiLimiter } from './middleware/rateLimiter.middleware.js';

const app = express();

// Security HTTP headers with comprehensive Content Security Policy
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://checkout.razorpay.com',
          'https://unpkg.com'
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://fonts.googleapis.com',
          'https://unpkg.com'
        ],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://*.tile.openstreetmap.org',
          'https://unpkg.com',
          'https://*.razorpay.com',
          'https://images.unsplash.com'
        ],
        connectSrc: [
          "'self'",
          'https://api.razorpay.com',
          'https://lumberjack.razorpay.com',
          'https://*.tile.openstreetmap.org'
        ],
        frameSrc: ["'self'", 'https://api.razorpay.com'],
        objectSrc: ["'none'"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// Cross-Origin Resource Sharing configuration with strict origin allowlist
const configuredOrigins = [config.clientUrl];
if (config.isDevelopment || config.isTest) {
  configuredOrigins.push(
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
  );
}

// Normalize all configured origins (trim and strip trailing slashes)
const allowedOrigins = new Set(
  configuredOrigins
    .filter(Boolean)
    .map((url) => url.trim().replace(/\/+$/, ''))
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-to-server API clients)
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.trim().replace(/\/+$/, '');

      // Strict exact match against allowed origins (rejects lookalikes, subdomains, or substrings)
      if (allowedOrigins.has(normalizedOrigin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true, // Allow cookies and auth headers to pass through CORS securely
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Test-Rate-Limit']
  })
);

// HTTP request logging in development
if (config.isDevelopment) {
  app.use(morgan('dev'));
}

// Request body parsers (preserving rawBody for payment webhook HMAC verification)
app.use(
  express.json({
    limit: '10mb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    }
  })
);
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// NoSQL Injection sanitizer applied globally across all request inputs
app.use(sanitizeNoSql);

// CSRF & Origin defense applied to mutating requests using browser credentials
app.use(csrfOriginProtection);

// Global distributed rate limiting on API namespace
app.use('/api', globalApiLimiter);

// Mount all API routes under /api
app.use('/api', routes);

// 404 handler for unmatched routes
app.use(notFoundHandler);

// Centralized error handling middleware
app.use(errorHandler);

export default app;
