import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Zap, LogOut, LayoutDashboard, Layers, Plus, Compass, Menu, X, Shield } from 'lucide-react';
import { APP_NAME } from '../utils/constants';
import { useAuth } from '../context';
import NotificationBell from '../components/notification/NotificationBell';

export const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const closeMenu = () => {
    setMobileMenuOpen(false);
  };

  return (
    <header className="navbar">
      <div className="navbar-container">
        <Link to="/" className="navbar-brand" onClick={closeMenu}>
          <div className="brand-logo-badge">
            <Zap size={22} className="brand-icon" />
          </div>
          <div className="brand-text">
            <span className="brand-title">{APP_NAME}</span>
            <span className="brand-subtitle">P2P Charging</span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="navbar-nav desktop-nav" aria-label="Main navigation">
          <Link to="/" className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}>
            Home
          </Link>

          {/* Role-specific Navigation */}
          {isAuthenticated && user?.role === 'host' ? (
            <>
              <Link to="/host/chargers" className={`nav-link ${location.pathname.startsWith('/host/chargers') && location.pathname !== '/host/chargers/new' ? 'active' : ''}`}>
                <Layers size={15} /> My Chargers
              </Link>
              <Link to="/host/bookings" className={`nav-link ${location.pathname.startsWith('/host/bookings') ? 'active' : ''}`}>
                Reservations
              </Link>
              <Link to="/host/reviews" className={`nav-link ${location.pathname.startsWith('/host/reviews') ? 'active' : ''}`}>
                Reviews
              </Link>
              <Link to="/host/chargers/new" className={`nav-link ${location.pathname === '/host/chargers/new' ? 'active' : ''}`}>
                <Plus size={15} /> List Charger
              </Link>
            </>
          ) : isAuthenticated && user?.role === 'driver' ? (
            <>
              <Link to="/driver/chargers" className={`nav-link ${location.pathname.startsWith('/driver/chargers') ? 'active' : ''}`}>
                <Compass size={15} /> Find Chargers
              </Link>
              <Link to="/driver/bookings" className={`nav-link ${location.pathname.startsWith('/driver/bookings') ? 'active' : ''}`}>
                My Bookings
              </Link>
              <Link to="/driver/vehicles" className={`nav-link ${location.pathname.startsWith('/driver/vehicles') ? 'active' : ''}`}>
                My Vehicles
              </Link>
            </>
          ) : isAuthenticated && user?.role === 'admin' ? (
            <Link to="/admin/dashboard" className={`nav-link ${location.pathname.startsWith('/admin') ? 'active' : ''}`}>
              <Shield size={15} /> Admin Console
            </Link>
          ) : (
            <>
              <Link to="/login" state={{ from: '/driver/chargers' }} className="nav-link">
                <Compass size={15} /> Find Chargers
              </Link>
              <Link to="/login" state={{ from: '/host/chargers/new', role: 'host' }} className="nav-link">
                List Your Charger
              </Link>
            </>
          )}
        </nav>

        {/* Desktop User Actions */}
        <div className="navbar-actions desktop-actions">
          {isAuthenticated ? (
            <div className="navbar-user-menu">
              <NotificationBell />
              <Link to={`/${user.role}/dashboard`} className="btn btn-secondary btn-sm user-dashboard-btn">
                <LayoutDashboard size={16} />
                <span>Dashboard</span>
              </Link>
              <div className="user-profile-tag" title={`Logged in as ${user.email}`}>
                <span className="user-tag-name">{user.name}</span>
                <span className={`user-role-badge role-${user.role}`}>{user.role}</span>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm logout-btn"
                onClick={handleLogout}
                title="Sign Out"
                aria-label="Sign out of account"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline">
                Sign In
              </Link>
              <Link to="/register" className="btn btn-primary">
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <div className="navbar-mobile-controls">
          {isAuthenticated && <NotificationBell />}
          <button
            type="button"
            className="navbar-mobile-toggle"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="navbar-mobile-drawer" role="dialog" aria-modal="true" aria-label="Mobile Navigation">
          <nav className="mobile-nav-links">
            <Link to="/" className="mobile-nav-link" onClick={closeMenu}>
              Home
            </Link>

            {isAuthenticated && user?.role === 'host' ? (
              <>
                <Link to="/host/chargers" className="mobile-nav-link" onClick={closeMenu}>
                  <Layers size={16} /> My Chargers
                </Link>
                <Link to="/host/bookings" className="mobile-nav-link" onClick={closeMenu}>
                  Reservations
                </Link>
                <Link to="/host/reviews" className="mobile-nav-link" onClick={closeMenu}>
                  Reviews
                </Link>
                <Link to="/host/chargers/new" className="mobile-nav-link" onClick={closeMenu}>
                  <Plus size={16} /> List Charger
                </Link>
              </>
            ) : isAuthenticated && user?.role === 'driver' ? (
              <>
                <Link to="/driver/chargers" className="mobile-nav-link" onClick={closeMenu}>
                  <Compass size={16} /> Find Chargers
                </Link>
                <Link to="/driver/bookings" className="mobile-nav-link" onClick={closeMenu}>
                  My Bookings
                </Link>
                <Link to="/driver/vehicles" className="mobile-nav-link" onClick={closeMenu}>
                  My Vehicles
                </Link>
              </>
            ) : isAuthenticated && user?.role === 'admin' ? (
              <Link to="/admin/dashboard" className="mobile-nav-link" onClick={closeMenu}>
                <Shield size={16} /> Admin Console
              </Link>
            ) : (
              <>
                <Link to="/login" state={{ from: '/driver/chargers' }} className="mobile-nav-link" onClick={closeMenu}>
                  <Compass size={16} /> Find Chargers
                </Link>
                <Link to="/login" state={{ from: '/host/chargers/new', role: 'host' }} className="mobile-nav-link" onClick={closeMenu}>
                  List Your Charger
                </Link>
              </>
            )}

            <div className="mobile-nav-divider" />

            {isAuthenticated ? (
              <div className="mobile-nav-user-box">
                <div className="mobile-user-info">
                  <span className="font-semibold">{user.name}</span>
                  <span className={`user-role-badge role-${user.role}`}>{user.role}</span>
                </div>
                <div className="mobile-user-actions">
                  <Link to={`/${user.role}/dashboard`} className="btn btn-secondary btn-sm" onClick={closeMenu}>
                    <LayoutDashboard size={15} /> Dashboard
                  </Link>
                  <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                    <LogOut size={15} /> Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <div className="mobile-auth-actions">
                <Link to="/login" className="btn btn-outline btn-block" onClick={closeMenu}>
                  Sign In
                </Link>
                <Link to="/register" className="btn btn-primary btn-block" onClick={closeMenu}>
                  Get Started
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};

export default Navbar;
