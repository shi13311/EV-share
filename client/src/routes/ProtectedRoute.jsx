import React from 'react';
import { Navigate, useLocation, Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context';
import LoadingSpinner from '../components/common/LoadingSpinner';

/**
 * Protected Route Guard Component
 * Enforces client-side authentication and role-based access control.
 *
 * @param {string[]} allowedRoles - Optional array of authorized roles for this route
 */
export const ProtectedRoute = ({ allowedRoles = [], children }) => {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner size="large" message="Verifying authentication session..." />;
  }

  // 1. Unauthenticated users redirected to login
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 2. Role-based permission check
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return (
      <div className="forbidden-page">
        <div className="forbidden-card">
          <ShieldAlert size={48} className="forbidden-icon" />
          <h2 className="forbidden-title">Access Restricted</h2>
          <p className="forbidden-text">
            Your current account role (<strong>{user.role}</strong>) does not have permission to view this section.
          </p>
          <div className="forbidden-actions">
            <Link to={`/${user.role}/dashboard`} className="btn btn-primary">
              <ArrowLeft size={16} /> Go to My Dashboard
            </Link>
            <Link to="/" className="btn btn-secondary">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
