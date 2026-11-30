import React, { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ProtectedRoute from './ProtectedRoute';

// Public Pages (eager or lazy)
const HomePage = lazy(() => import('../pages/HomePage'));
const LoginPage = lazy(() => import('../pages/LoginPage'));
const RegisterPage = lazy(() => import('../pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));

// Dashboards
const DriverDashboard = lazy(() => import('../pages/dashboards/DriverDashboard'));
const HostDashboard = lazy(() => import('../pages/dashboards/HostDashboard'));
const AdminDashboard = lazy(() => import('../pages/dashboards/AdminDashboard'));

// Driver Pages
const DriverProfilePage = lazy(() => import('../pages/driver/DriverProfilePage'));
const VehicleListPage = lazy(() => import('../pages/driver/VehicleListPage'));
const VehicleFormPage = lazy(() => import('../pages/driver/VehicleFormPage'));
const DriverChargerDiscoveryPage = lazy(() => import('../pages/driver/DriverChargerDiscoveryPage'));
const DriverChargerDetailPage = lazy(() => import('../pages/driver/DriverChargerDetailPage'));
const DriverBookingsPage = lazy(() => import('../pages/driver/DriverBookingsPage'));
const DriverBookingDetailPage = lazy(() => import('../pages/driver/DriverBookingDetailPage'));

// Host Pages
const HostProfilePage = lazy(() => import('../pages/host/HostProfilePage'));
const HostChargerListPage = lazy(() => import('../pages/host/HostChargerListPage'));
const HostChargerFormPage = lazy(() => import('../pages/host/HostChargerFormPage'));
const HostChargerDetailPage = lazy(() => import('../pages/host/HostChargerDetailPage'));
const HostAvailabilityPage = lazy(() => import('../pages/host/HostAvailabilityPage'));
const HostBookingsPage = lazy(() => import('../pages/host/HostBookingsPage'));
const HostBookingDetailPage = lazy(() => import('../pages/host/HostBookingDetailPage'));
const HostReviewsPage = lazy(() => import('../pages/host/HostReviewsPage'));

// Notifications
const NotificationsPage = lazy(() => import('../pages/NotificationsPage'));

export const AppRoutes = () => {
  return (
    <Suspense fallback={<LoadingSpinner size="large" message="Loading view..." />}>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          {/* Public Routes */}
          <Route index element={<HomePage />} />
          <Route path="" element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />

          {/* Protected Driver Routes */}
          <Route
            path="driver/dashboard"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <DriverDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/profile"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <DriverProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/vehicles"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <VehicleListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/vehicles/new"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <VehicleFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/vehicles/:id/edit"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <VehicleFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/chargers"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <DriverChargerDiscoveryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/chargers/:id"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <DriverChargerDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/bookings"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <DriverBookingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/bookings/:id"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <DriverBookingDetailPage />
              </ProtectedRoute>
            }
          />

          {/* Protected Host Routes */}
          <Route
            path="host/dashboard"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/profile"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/chargers"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostChargerListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/chargers/new"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostChargerFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/chargers/:id"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostChargerDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/chargers/:id/edit"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostChargerFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/chargers/:id/availability"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostAvailabilityPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/bookings"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostBookingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/bookings/:id"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostBookingDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="host/reviews"
            element={
              <ProtectedRoute allowedRoles={['host']}>
                <HostReviewsPage />
              </ProtectedRoute>
            }
          />

          {/* Protected Admin Routes */}
          <Route
            path="admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Protected Notifications Route */}
          <Route
            path="notifications"
            element={
              <ProtectedRoute allowedRoles={['driver', 'host', 'admin']}>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />

          {/* 404 Fallback */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
