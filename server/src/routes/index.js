import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import vehicleRoutes from './vehicle.routes.js';
import hostRoutes from './host.routes.js';
import chargerRoutes from './charger.routes.js';
import bookingRoutes from './booking.routes.js';
import paymentRoutes from './payment.routes.js';
import reviewRoutes from './review.routes.js';
import notificationRoutes from './notification.routes.js';
import adminRoutes from './admin.routes.js';

const router = Router();

// Foundational endpoints (Module 1)
router.use('/health', healthRoutes);

// Authentication & Session endpoints (Module 2)
router.use('/auth', authRoutes);

// User Profile endpoints (Module 3)
router.use('/users', userRoutes);

// Driver Vehicle endpoints (Module 3)
router.use('/vehicles', vehicleRoutes);

// Host Profile & Charger Listing endpoints (Module 4)
router.use('/host', hostRoutes);

// Public / Driver Charger Discovery endpoints (Module 5)
router.use('/chargers', chargerRoutes);

// Booking & Reservation endpoints (Module 7)
router.use('/bookings', bookingRoutes);

// Pricing & Payment endpoints (Module 8)
router.use('/payments', paymentRoutes);

// Reviews, Ratings & Reports endpoints (Module 9)
router.use('/reviews', reviewRoutes);

// Notifications endpoints (Module 10)
router.use('/notifications', notificationRoutes);

// Admin Dashboard & Controls endpoints (Module 11)
router.use('/admin', adminRoutes);

export default router;
